// ============================================================================
// IRIS — modèle d'inondation à onde inertielle sur le relief (ADR 0010, 0103)
//
// Ce que ce module calcule : l'écoulement d'un VOLUME d'eau injecté en un
// point selon un hydrogramme (le débit au fil du temps) sur la grille
// d'altitude, pas à pas dans le temps. Chaque cellule porte une lame d'eau ;
// chaque face entre deux cellules porte un débit unitaire (m²/s) qui suit la
// pente de la surface de l'eau et que la rugosité freine — l'équation de
// l'onde inertielle de Bates, Horritt & Fewtrell (2010), celle des modèles de
// plaine d'inondation de type LISFLOOD-FP. Le volume se conserve : ce qui
// entre est au sol, parti en mer, ou sorti du relief chargé par ses bords.
//
// Au fil du calcul, chaque cellule garde ce qu'une évacuation demande : la
// plus haute lame qu'elle a portée, la plus forte classe de danger qu'elle a
// connue (`hazard.ts` : hauteur et vitesse ensemble), et l'heure où l'eau l'a
// atteinte.
//
// Ce que ce module NE fait PAS : ni turbulence, ni ouvrages que le relief ne
// résout pas (ponts, digues fines), ni infiltration, ni pluie, ni rugosité
// distribuée. Un relief à 30–130 m et une rugosité unique : un ORDRE DE
// GRANDEUR de propagation — où l'eau va, en combien de temps, à quelle
// profondeur — pour cadrer une évacuation, pas une étude hydraulique. Pur :
// se teste sur des grilles de synthèse.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import { hazardClass } from "@/lib/flood/hazard";
import type { PixelBox } from "@/lib/sim/spread";

export type { PixelBox };

const G = 9.81;
const WEST = 1;
const EAST = 2;
const NORTH = 4;
const SOUTH = 8;
/** Lame (m) à partir de laquelle une cellule est dite inondée : dix centimètres. */
export const FLOODED_DEPTH = 0.1;
/** À cette altitude (m) ou dessous, une cellule peut être la mer… */
export const SEA_LEVEL = 0;
/** … et elle l'est quand la nappe de cellules basses à laquelle elle tient couvre au moins cette surface (km²). */
export const SEA_MIN_KM2 = 1;

/**
 * Où est la mer dans ce relief : 1 pour chaque cellule qui en fait partie.
 * Le relief donne zéro à la surface de la mer, mais aussi à des cuvettes de
 * plaine basse et à ses propres défauts (le Gharb en compte plus de cent, à
 * vingt kilomètres du rivage) : n'est la mer qu'une nappe d'un seul tenant, à
 * l'altitude zéro ou dessous, d'au moins `SEA_MIN_KM2`. Une cuvette plus
 * petite est un sol comme un autre : l'eau s'y accumule.
 */
export function seaMask(elev: Float32Array, width: number, height: number, dx: number): Uint8Array {
  const n = width * height;
  const mask = new Uint8Array(n);
  const file = new Int32Array(n);
  const assez = Math.max(1, Math.ceil((SEA_MIN_KM2 * 1e6) / (dx * dx)));
  let fin = 0;
  for (let i = 0; i < n; i++) {
    if (mask[i] !== 0 || !(elev[i] <= SEA_LEVEL)) continue;
    // La nappe qui tient à cette cellule, parcourue de proche en proche ; 2 : vue, pas encore jugée.
    const debut = fin;
    file[fin++] = i;
    mask[i] = 2;
    for (let k = debut; k < fin; k++) {
      const c = file[k];
      const x = c % width;
      if (x > 0 && mask[c - 1] === 0 && elev[c - 1] <= SEA_LEVEL) mask[(file[fin++] = c - 1)] = 2;
      if (x < width - 1 && mask[c + 1] === 0 && elev[c + 1] <= SEA_LEVEL) mask[(file[fin++] = c + 1)] = 2;
      if (c >= width && mask[c - width] === 0 && elev[c - width] <= SEA_LEVEL) mask[(file[fin++] = c - width)] = 2;
      if (c < n - width && mask[c + width] === 0 && elev[c + width] <= SEA_LEVEL) mask[(file[fin++] = c + width)] = 2;
    }
    const mer = fin - debut >= assez ? 1 : 3;
    for (let k = debut; k < fin; k++) mask[file[k]] = mer;
  }
  for (let i = 0; i < n; i++) if (mask[i] === 3) mask[i] = 0;
  return mask;
}

/** Ce point du relief est-il en mer ? */
export function isSea(grid: DemGrid, dx: number, px: number, py: number): boolean {
  return seaMask(grid.elev, grid.width, grid.height, dx)[py * grid.width + px] === 1;
}

export interface HydroParams {
  /** Rugosité de Manning n (s·m^-1/3) — 0,05 : plaine d'inondation avec cultures, haies, bâti épars. */
  manning: number;
  /** Lame (m) en dessous de laquelle une face ne coule pas — évite les oscillations sur un film d'eau. */
  hmin: number;
  /** Pas de temps maximal (s), quand l'eau est peu profonde et lente. */
  dtMax: number;
  /** Coefficient de Courant : la fraction du pas de temps limite que l'on s'autorise. */
  alpha: number;
}

export const HYDRO_DEFAULTS: HydroParams = { manning: 0.05, hmin: 0.01, dtMax: 10, alpha: 0.7 };

// --- hydrogrammes -----------------------------------------------------------------

/** Un hydrogramme : le débit (m³/s) injecté au point de départ à l'instant `t` (s). */
export type Hydrograph = (tSeconds: number) => number;

/** Crue ou rupture : montée jusqu'au pic puis décrue — un triangle, `riseFraction` du temps à monter. */
export function triangularHydrograph(peakQ: number, durationS: number, riseFraction = 1 / 3): Hydrograph {
  const tr = Math.max(1, durationS * riseFraction);
  const tf = Math.max(1, durationS - tr);
  return (t) => (t < 0 || t >= tr + tf ? 0 : t < tr ? (peakQ * t) / tr : peakQ * (1 - (t - tr) / tf));
}

/** Déversement : un débit constant pendant la durée. */
export function plateauHydrograph(q: number, durationS: number): Hydrograph {
  return (t) => (t >= 0 && t < durationS ? q : 0);
}

/** Volume total (m³) d'un hydrogramme sur une durée — intégration au point milieu, pas `dt`. */
export function hydrographVolume(h: Hydrograph, durationS: number, dt = 60): number {
  let v = 0;
  for (let t = 0; t < durationS; t += dt) v += h(Math.min(durationS, t + dt / 2)) * Math.min(dt, durationS - t);
  return v;
}

/** Débit de pointe d'une rupture de barrage (Froehlich 1995) : `V` en m³, `H` hauteur d'eau au barrage (m) → m³/s. */
export function froehlichPeak(volumeM3: number, heightM: number): number {
  return 0.607 * Math.pow(Math.max(0, volumeM3), 0.295) * Math.pow(Math.max(0, heightM), 1.24);
}

// --- scénarios --------------------------------------------------------------------

export type FloodSource = "river" | "lake" | "dam";

/** Ce que l'opérateur règle : la source, ses chiffres et la durée jouée. L'étendue du relief se règle seule (`plan.ts`). */
export interface FloodScenarioParams {
  source: FloodSource;
  /** Rivière : débit de pointe (m³/s) et durée de la crue (h). */
  peakQ: number;
  durationH: number;
  /** Lac : volume déversé (hm³) sur la durée ; barrage : volume de la retenue (hm³). */
  volumeHm3: number;
  /** Barrage : hauteur d'eau au barrage (m) — avec le volume, elle donne le débit de pointe. */
  damHeightM: number;
  /** Horizon simulé (h). */
  horizonH: number;
}

export interface FloodScenario {
  hydrograph: Hydrograph;
  /** Débit de pointe (m³/s), durée de l'apport (s), volume total (m³). */
  peakQ: number;
  durationS: number;
  volumeM3: number;
}

/** L'hydrogramme d'un scénario et ses chiffres dérivés — les mêmes pour le calcul et pour l'écran. */
export function scenarioOf(p: FloodScenarioParams): FloodScenario {
  if (p.source === "river") {
    const durationS = p.durationH * 3600;
    return { hydrograph: triangularHydrograph(p.peakQ, durationS), peakQ: p.peakQ, durationS, volumeM3: (p.peakQ * durationS) / 2 };
  }
  const volumeM3 = p.volumeHm3 * 1e6;
  if (p.source === "lake") {
    const durationS = p.durationH * 3600;
    const q = volumeM3 / durationS;
    return { hydrograph: plateauHydrograph(q, durationS), peakQ: q, durationS, volumeM3 };
  }
  // Barrage : la pointe vient de la retenue et de sa hauteur (Froehlich), la
  // vidange dure le temps de passer ce volume sous un triangle raide.
  const peakQ = Math.max(1, froehlichPeak(volumeM3, p.damHeightM));
  const durationS = (2 * volumeM3) / peakQ;
  return { hydrograph: triangularHydrograph(peakQ, durationS, 1 / 4), peakQ, durationS, volumeM3 };
}

// --- la simulation ----------------------------------------------------------------

/**
 * L'état de l'eau sur la grille et son avancement pas à pas. Les bords de la
 * grille sont ouverts (l'eau qui les atteint quitte le domaine, comptée) ; la
 * mer boit ce qui l'atteint (compté à part) ; une altitude inconnue (tuile
 * absente) est un mur. Seules les cellules mouillées et leurs voisines sont
 * visitées : le coût suit l'emprise, pas la grille.
 */
export class FloodSimulation {
  readonly width: number;
  readonly height: number;
  private readonly elev: Float32Array;
  /** Où est la mer (1) : l'eau qui l'atteint y part. */
  private readonly sea: Uint8Array;
  /** Lame d'eau (m) par cellule. */
  readonly h: Float32Array;
  /** Débit unitaire (m²/s) à travers la face EST de chaque cellule (positif vers l'est) et sa face SUD (positif vers le sud). */
  readonly qx: Float32Array;
  readonly qy: Float32Array;
  private readonly flag: Uint8Array;
  /** Où une cellule touche le bord de la grille (bits ouest, est, nord, sud) ; 0 à l'intérieur. */
  private readonly edge: Uint8Array;
  private readonly list: Int32Array;
  private count = 0;
  /** Les cellules qui reçoivent l'apport : le point de départ et ses voisines (3 × 3). */
  readonly seeds: number[] = [];
  /** Par cellule, sur tout le calcul : la plus haute lame (m), la plus forte classe de danger (0 : jamais inondée), l'heure d'arrivée de l'eau (s ; NaN : jamais). */
  readonly peak: Float32Array;
  readonly hazard: Uint8Array;
  readonly arrival: Float32Array;
  /** La boîte des cellules inondées à un moment ou à un autre (bornes hautes exclusives), ou `null`. */
  ever: PixelBox | null = null;
  /** Temps simulé (s), pas effectués, volumes cumulés (m³) entré, parti en mer et sorti par les bords, lame maximale courante (m). */
  t = 0;
  steps = 0;
  volumeIn = 0;
  volumeSea = 0;
  volumeEdge = 0;
  hmax = 0;
  /** Cellules visitées, tous pas confondus : ce que le calcul a coûté. */
  cellSteps = 0;

  constructor(
    grid: DemGrid,
    /** Taille au sol d'une cellule (m). */
    readonly dx: number,
    seedPx: number,
    seedPy: number,
    readonly hydrograph: Hydrograph,
    readonly params: HydroParams = HYDRO_DEFAULTS,
  ) {
    this.width = grid.width;
    this.height = grid.height;
    this.elev = grid.elev;
    this.sea = seaMask(grid.elev, grid.width, grid.height, dx);
    const n = grid.width * grid.height;
    this.h = new Float32Array(n);
    this.qx = new Float32Array(n);
    this.qy = new Float32Array(n);
    this.flag = new Uint8Array(n);
    this.list = new Int32Array(n);
    this.peak = new Float32Array(n);
    this.hazard = new Uint8Array(n);
    this.arrival = new Float32Array(n).fill(NaN);
    this.edge = new Uint8Array(n);
    for (let x = 0; x < this.width; x++) {
      this.edge[x] |= NORTH;
      this.edge[n - this.width + x] |= SOUTH;
    }
    for (let y = 0; y < this.height; y++) {
      this.edge[y * this.width] |= WEST;
      this.edge[y * this.width + this.width - 1] |= EAST;
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dxp = -1; dxp <= 1; dxp++) {
        const x = seedPx + dxp;
        const y = seedPy + dy;
        if (x <= 0 || y <= 0 || x >= this.width - 1 || y >= this.height - 1) continue;
        const i = y * this.width + x;
        if (!Number.isFinite(this.elev[i])) continue;
        this.seeds.push(i);
        this.flag[i] = 2;
        this.list[this.count++] = i;
      }
    }
    for (const s of this.seeds) this.activateAround(s);
  }

  /** Cellules visitées à ce pas — la mesure du coût. */
  get activeCells(): number {
    return this.count;
  }

  /** Ce qui a quitté le relief chargé (m³) : en mer, ou par ses bords. */
  get volumeOut(): number {
    return this.volumeSea + this.volumeEdge;
  }

  private activate(i: number): void {
    const z = this.elev[i];
    if (this.flag[i] || z !== z) return;
    this.flag[i] = 1;
    this.list[this.count++] = i;
  }

  private activateAround(i: number): void {
    const x = i % this.width;
    if (x > 0) this.activate(i - 1);
    if (x < this.width - 1) this.activate(i + 1);
    if (i >= this.width) this.activate(i - this.width);
    if (i + this.width < this.h.length) this.activate(i + this.width);
  }

  /**
   * Un pas de temps adaptatif ; rend sa durée (s). Écrit pour être court à
   * exécuter : c'est lui que le calcul répète des milliers de fois sur chaque
   * cellule mouillée. Le bord de la grille se lit dans `edge`, sans division.
   */
  step(): number {
    const w = this.width;
    const { h, qx, qy, elev, sea, edge, flag, list, peak, hazard, arrival, dx } = this;
    const hmin = this.params.hmin;
    const n2 = this.params.manning * this.params.manning;
    const dt = Math.min(this.params.dtMax, (this.params.alpha * dx) / Math.sqrt(G * Math.max(this.hmax, hmin)));
    const count = this.count;
    const gdt = G * dt;
    const friction = gdt * n2;
    const invdx = 1 / dx;

    // 1. Les faces est et sud de chaque cellule : l'onde inertielle, freinée par la rugosité, jamais plus
    //    vite que l'onde (le régime critique borne le débit, Froude ≤ 1). La lame qui coule est ce que la
    //    surface la plus haute laisse au-dessus du sol le plus haut ; une altitude inconnue est un mur.
    for (let k = 0; k < count; k++) {
      const i = list[k];
      const b = edge[i];
      const zi = elev[i];
      const ei = zi + h[i];
      if ((b & EAST) === 0) {
        const zj = elev[i + 1];
        let qn = 0;
        if (zj === zj) {
          const ej = zj + h[i + 1];
          const hf = (ei > ej ? ei : ej) - (zi > zj ? zi : zj);
          if (hf > hmin) {
            const q = qx[i];
            // hf^(7/3) = hf² · ∛hf : le même nombre, sans l'appel coûteux à une puissance quelconque.
            qn = (q - gdt * hf * (ej - ei) * invdx) / (1 + (friction * (q < 0 ? -q : q)) / (hf * hf * Math.cbrt(hf)));
            const qc = hf * Math.sqrt(G * hf);
            if (qn > qc) qn = qc;
            else if (qn < -qc) qn = -qc;
          }
        }
        qx[i] = qn;
      }
      if ((b & SOUTH) === 0) {
        const zj = elev[i + w];
        let qn = 0;
        if (zj === zj) {
          const ej = zj + h[i + w];
          const hf = (ei > ej ? ei : ej) - (zi > zj ? zi : zj);
          if (hf > hmin) {
            const q = qy[i];
            qn = (q - gdt * hf * (ej - ei) * invdx) / (1 + (friction * (q < 0 ? -q : q)) / (hf * hf * Math.cbrt(hf)));
            const qc = hf * Math.sqrt(G * hf);
            if (qn > qc) qn = qc;
            else if (qn < -qc) qn = -qc;
          }
        }
        qy[i] = qn;
      }
    }

    // 2. Une cellule ne donne pas plus qu'elle n'a : ses sorties se réduisent au prorata.
    const r = dt * invdx;
    for (let k = 0; k < count; k++) {
      const i = list[k];
      const b = edge[i];
      const oE = qx[i] > 0 ? qx[i] : 0;
      const oW = (b & WEST) === 0 && qx[i - 1] < 0 ? -qx[i - 1] : 0;
      const oS = qy[i] > 0 ? qy[i] : 0;
      const oN = (b & NORTH) === 0 && qy[i - w] < 0 ? -qy[i - w] : 0;
      const out = (oE + oW + oS + oN) * r;
      if (out > h[i] && out > 0) {
        const s = h[i] / out;
        if (oE > 0) qx[i] *= s;
        if (oW > 0) qx[i - 1] *= s;
        if (oS > 0) qy[i] *= s;
        if (oN > 0) qy[i - w] *= s;
      }
    }

    // 3. Les lames : l'apport de l'hydrogramme au point de départ, puis le bilan des faces.
    // Le débit moyen du pas (trapèze) : un hydrogramme qui s'arrête au milieu d'un pas n'injecte pas un pas entier.
    const q = 0.5 * (this.hydrograph(this.t) + this.hydrograph(this.t + dt));
    if (q > 0 && this.seeds.length > 0) {
      const apport = (q * dt) / (this.seeds.length * dx * dx);
      for (const s of this.seeds) h[s] += apport;
      this.volumeIn += q * dt;
    }
    for (let k = 0; k < count; k++) {
      const i = list[k];
      const b = edge[i];
      const bilan = ((b & WEST) === 0 ? qx[i - 1] : 0) - qx[i] + ((b & NORTH) === 0 ? qy[i - w] : 0) - qy[i];
      const v = h[i] + r * bilan;
      h[i] = v > 0 ? v : 0;
    }

    // 4. Les bords sont ouverts et la mer boit : l'eau qui les atteint quitte le domaine.
    // 5. Qui a de l'eau réveille ses voisines ; la lame maximale règle le prochain pas.
    // 6. Chaque cellule garde sa plus haute lame, son plus fort danger, l'heure où l'eau l'a atteinte.
    let hmax = 0;
    const cell = dx * dx;
    const tEnd = this.t + dt;
    for (let k = 0; k < count; k++) {
      const i = list[k];
      const v = h[i];
      if (v <= 0) continue;
      if (edge[i] !== 0) {
        this.volumeEdge += v * cell;
        h[i] = 0;
        continue;
      }
      if (sea[i] !== 0) {
        this.volumeSea += v * cell;
        h[i] = 0;
        continue;
      }
      if (v > hmax) hmax = v;
      if (v > hmin) {
        if (flag[i - 1] === 0) this.activate(i - 1);
        if (flag[i + 1] === 0) this.activate(i + 1);
        if (flag[i - w] === 0) this.activate(i - w);
        if (flag[i + w] === 0) this.activate(i + w);
      }
      if (v > peak[i]) peak[i] = v;
      if (v < FLOODED_DEPTH) continue;
      if (hazard[i] === 0) {
        arrival[i] = tEnd;
        const x = i % w;
        const y = (i - x) / w;
        const e = this.ever;
        if (!e) this.ever = { x0: x, y0: y, x1: x + 1, y1: y + 1 };
        else {
          if (x < e.x0) e.x0 = x;
          if (y < e.y0) e.y0 = y;
          if (x >= e.x1) e.x1 = x + 1;
          if (y >= e.y1) e.y1 = y + 1;
        }
      }
      // La vitesse au centre : la moyenne des débits de ses faces opposées, sur sa lame — jamais plus vite que l'onde.
      const ux = 0.5 * (qx[i - 1] + qx[i]);
      const uy = 0.5 * (qy[i - w] + qy[i]);
      let speed = Math.sqrt(ux * ux + uy * uy) / v;
      const wave = Math.sqrt(G * v);
      if (speed > wave) speed = wave;
      const cls = hazardClass(v, speed);
      if (cls > hazard[i]) hazard[i] = cls;
    }
    this.hmax = hmax;
    this.t = tEnd;
    this.steps++;
    this.cellSteps += count;
    if (this.steps % 64 === 0) this.compact();
    return dt;
  }

  /** Avance jusqu'à l'instant `tTarget` (s). */
  advance(tTarget: number): void {
    while (this.t < tTarget) this.step();
  }

  /** Oublie les cellules sèches sans voisine mouillée — la liste suit l'emprise. */
  private compact(): void {
    const { h, width: w, list, flag } = this;
    const n = h.length;
    let m = 0;
    for (let k = 0; k < this.count; k++) {
      const i = list[k];
      const x = i % w;
      const garde =
        flag[i] === 2 ||
        h[i] > 0 ||
        (x > 0 && h[i - 1] > 0) ||
        (x < w - 1 && h[i + 1] > 0) ||
        (i >= w && h[i - w] > 0) ||
        (i + w < n && h[i + w] > 0);
      if (garde) list[m++] = i;
      else {
        flag[i] = 0;
        this.qx[i] = 0;
        this.qy[i] = 0;
      }
    }
    this.count = m;
    // Dans l'ordre de la grille : le pas suivant lit la mémoire de proche en proche, au lieu d'y sauter au hasard
    // de l'ordre où l'eau a réveillé les cellules.
    list.subarray(0, m).sort();
  }

  /** Volume d'eau au sol (m³). */
  volumeOnGround(): number {
    let v = 0;
    for (let k = 0; k < this.count; k++) v += this.h[this.list[k]];
    return v * this.dx * this.dx;
  }

  /** Nombre de cellules dont la lame dépasse `threshold` (m). */
  wetCount(threshold: number): number {
    let c = 0;
    for (let k = 0; k < this.count; k++) if (this.h[this.list[k]] > threshold) c++;
    return c;
  }

  /** La boîte (px, bornes hautes exclusives) des cellules dont la lame dépasse `threshold`, ou `null`. */
  wetBox(threshold: number): PixelBox | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < this.count; k++) {
      const i = this.list[k];
      if (this.h[i] <= threshold) continue;
      const x = i % this.width;
      const y = (i - x) / this.width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  }
}
