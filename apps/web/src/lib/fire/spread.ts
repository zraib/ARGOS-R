// ============================================================================
// IRIS — un feu de forêt qui gagne le relief (ADR 0102)
//
// Ce que ce module calcule : l'HEURE D'ARRIVÉE du front en chaque cellule du
// relief, depuis un point d'allumage, et la vitesse à laquelle il y arrive.
//
// En chaque cellule, le modèle de Rothermel (`rothermel.ts`) donne la vitesse
// du feu pour le combustible choisi et son humidité ; le vent et la pente de
// la cellule s'y composent en un seul vecteur (Rothermel 1983), qui dit vers
// où le feu court le plus vite, à quelle vitesse, et l'allongement de son
// ellipse. Le front est ensuite propagé par le temps minimal de parcours
// (Finney 2002) : de chaque cellule atteinte, le feu gagne en ligne droite les
// cellules des alentours, chaque cellule du trajet étant franchie à la vitesse
// que son ellipse donne dans cette direction.
//
// Ce que ce module ne fait pas : ni sautes de feu, ni passage en cimes, ni
// carte du combustible (l'opérateur choisit le lit dominant, le même partout),
// ni action des secours. La mer ne brûle pas ; un lac, une ville ou une route
// ne sont pas connus et n'arrêtent rien. C'est une enveloppe de propagation
// libre pour cadrer une évacuation et des coupures, pas une prévision. Pur.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import { seaMask } from "@/lib/flood/hydro";
import type { PixelBox } from "@/lib/sim/spread";
import type { FuelKind } from "@/lib/fire/fuels";
import {
  burning,
  deadMoisture,
  eccentricity,
  firelineIntensity,
  flameClass,
  flameLength,
  fuelBed,
  lengthToBreadth,
  midflameWind,
  slopeFactor,
  windFactor,
  windOfFactor,
  type Burning,
  type FlameClass,
  type FuelBed,
} from "@/lib/fire/rothermel";

export interface FireParams {
  fuel: FuelKind;
  /** Vent à 10 m (km/h) et direction D'OÙ il vient (degrés, convention météo). */
  windKmh: number;
  windFromDeg: number;
  /** Humidité relative de l'air (%) et température (°C) : elles fixent l'humidité du combustible mort. */
  humidityPct: number;
  tempC: number;
  /** Eau dans la végétation vivante (% de la masse sèche) : 60 en fin d'été, 100 en saison, 150 au printemps. */
  livePct: number;
}

/** Les réglages du simulateur : l'hypothèse, et la durée jouée (h). */
export interface FireSetup extends FireParams {
  horizonH: number;
}

/** Un après-midi d'été sur un matorral, vent d'ouest : ce que le simulateur propose à l'ouverture. */
export const FIRE_DEFAULTS: FireSetup = { fuel: "matorral", windKmh: 25, windFromDeg: 270, humidityPct: 25, tempC: 32, livePct: 80, horizonH: 6 };

/** Le relief se charge entre ces zooms : cellules d'environ 30 m au plus fin, 260 m au plus large. */
export const RELIEF_ZOOM = [9, 12] as const;

/**
 * Le zoom du relief à charger : le plus fin dont une tuile contient la course
 * attendue du front de tête. Trois tuiles de côté sont chargées, le point
 * d'allumage dans celle du milieu : le front a ainsi au moins une tuile devant
 * lui. La pente peut l'allonger, d'où la marge.
 */
export function reliefZoom(setup: FireSetup, lat: number): number {
  const reachKm = (behaviourOf(setup).head * setup.horizonH * 60) / 1000;
  for (let z = RELIEF_ZOOM[1]; z > RELIEF_ZOOM[0]; z--) {
    const tileKm = (40_075 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
    if (reachKm * 1.3 <= tileKm) return z;
  }
  return RELIEF_ZOOM[0];
}

/** Ce que les réglages donnent en terrain plat, avant tout calcul : ce que le panneau annonce. */
export interface FireBehaviour {
  /** Humidité du combustible mort fin (%). */
  deadPct: number;
  /** Le lit brûle-t-il à cette humidité ? */
  burns: boolean;
  /** Vitesse de tête, de flanc et à contre-vent (m/min). */
  head: number;
  flank: number;
  back: number;
  /** Allongement de l'ellipse. */
  lb: number;
  /** Puissance du front de tête (kW/m), sa flamme (m), et ce que les secours peuvent en faire. */
  intensityKw: number;
  flameM: number;
  flameClass: FlameClass;
}

/** L'humidité du combustible que ces réglages donnent. */
function moistureOf(p: FireParams) {
  return { ...deadMoisture(p.tempC, p.humidityPct), live: Math.max(0.3, p.livePct / 100) };
}

export function behaviourOf(p: FireParams): FireBehaviour {
  const bed = fuelBed(p.fuel);
  const m = moistureOf(p);
  const b = burning(bed, m);
  const midflame = midflameWind(bed.model, p.windKmh);
  const head = b.r0 * (1 + windFactor(bed, midflame));
  const lb = lengthToBreadth(midflame);
  const e = eccentricity(lb);
  const intensityKw = firelineIntensity(b.heatKj, head);
  const flameM = flameLength(intensityKw);
  return {
    deadPct: m.h1 * 100,
    burns: b.r0 > 0,
    head,
    back: (head * (1 - e)) / (1 + e),
    // La demi-largeur d'une ellipse dont le point d'allumage occupe le foyer arrière.
    flank: head * Math.sqrt((1 - e) / (1 + e)),
    lb,
    intensityKw,
    flameM,
    flameClass: flameClass(flameM),
  };
}

/** Une voisine : décalage de colonne et de ligne, distance en cellules, direction (cosinus vers l'est, sinus vers le nord), et les cellules du trajet. */
export interface Neighbour {
  ox: number;
  oy: number;
  d: number;
  cx: number;
  sy: number;
  /** Les cellules que le trajet touche, de la première après le départ jusqu'à l'arrivée comprise : décalages (colonne, ligne) à la suite. */
  path: number[];
}

/**
 * Les voisines d'une cellule : toutes celles à `reach` cellules au plus dont le
 * décalage ne se réduit pas (1,0 mais pas 2,0). Plus il y en a, plus le front
 * peut prendre de directions : avec seize seulement, un feu très allongé par le
 * vent sort en pointe au lieu d'une ellipse, et perd jusqu'au tiers de sa
 * surface.
 */
export function neighbours(reach: number): Neighbour[] {
  const pgcd = (a: number, b: number): number => (b === 0 ? a : pgcd(b, a % b));
  const out: Neighbour[] = [];
  for (let oy = -reach; oy <= reach; oy++) {
    for (let ox = -reach; ox <= reach; ox++) {
      if ((ox === 0 && oy === 0) || pgcd(Math.abs(ox), Math.abs(oy)) !== 1) continue;
      const d = Math.hypot(ox, oy);
      // Un pas par unité du plus grand décalage, arrondi à la cellule.
      const steps = Math.max(Math.abs(ox), Math.abs(oy));
      const path: number[] = [];
      for (let k = 1; k <= steps; k++) path.push(Math.round((ox * k) / steps), Math.round((oy * k) / steps));
      // Les lignes de la grille descendent vers le sud.
      out.push({ ox, oy, d, cx: ox / d, sy: -oy / d, path });
    }
  }
  return out;
}

/**
 * Jusqu'où une cellule voit ses voisines : huit cellules, soit 176 directions.
 * Mesuré en terrain plat contre l'ellipse exacte : la surface est retrouvée à
 * 5 % près dans le pire cas (allongement de 4,5, vent dans l'axe de la grille),
 * à 1 % près pour un allongement de 2,5. À seize directions il en manquait
 * jusqu'à la moitié.
 */
export const NEIGHBOUR_REACH = 8;
const NEIGHBOURS = neighbours(NEIGHBOUR_REACH);

/**
 * Le calcul lui-même : un temps minimal de parcours sur la grille, avançable
 * par tranches (`run`) pour ne pas figer l'écran. Une altitude inconnue ne
 * brûle pas ; les bords de la grille arrêtent le calcul, pas le feu : l'emprise
 * peut être tronquée, et se dit.
 */
export class FireSpread {
  /** Heure d'arrivée du front (min) par cellule ; Infinity : jamais atteinte avant l'horizon. */
  readonly arrival: Float32Array;
  /** Vitesse à laquelle le front y est arrivé (m/min). */
  readonly rate: Float32Array;
  readonly bed: FuelBed;
  readonly burning: Burning;
  readonly behaviour: FireBehaviour;
  /** Par cellule : la vitesse de l'ellipse vers l'arrière de son grand axe, et son excentricité portée par la direction de plus grande vitesse. */
  private readonly num: Float32Array;
  private readonly ex: Float32Array;
  private readonly ey: Float32Array;
  private readonly settled: Uint8Array;
  private readonly heapT: number[] = [];
  private readonly heapI: number[] = [];
  private readonly width: number;
  private readonly height: number;
  /** Cellules atteintes avant l'horizon, la plus tardive, et si le front a touché un bord. */
  cells = 0;
  maxArrival = 0;
  truncated = false;
  done = false;

  constructor(
    grid: DemGrid,
    /** Taille au sol d'une cellule (m). */
    readonly dx: number,
    seedPx: number,
    seedPy: number,
    readonly params: FireParams,
    /** Horizon (min) au-delà duquel on ne calcule plus. */
    readonly horizonMin: number,
    /** Les voisines que chaque cellule gagne ; celles du module, sauf pour en mesurer l'effet. */
    private readonly voisines: readonly Neighbour[] = NEIGHBOURS,
  ) {
    const w = (this.width = grid.width);
    const h = (this.height = grid.height);
    const n = w * h;
    this.arrival = new Float32Array(n).fill(Infinity);
    this.rate = new Float32Array(n);
    this.settled = new Uint8Array(n);
    this.num = new Float32Array(n);
    this.ex = new Float32Array(n);
    this.ey = new Float32Array(n);
    this.bed = fuelBed(params.fuel);
    this.burning = burning(this.bed, moistureOf(params));
    this.behaviour = behaviourOf(params);
    this.field(grid.elev);
    const seed = seedPy * w + seedPx;
    if (this.burning.r0 > 0 && seedPx >= 0 && seedPy >= 0 && seedPx < w && seedPy < h && this.num[seed] > 0) {
      this.arrival[seed] = 0;
      this.rate[seed] = this.behaviour.head;
      this.push(0, seed);
    } else this.done = true;
  }

  /**
   * L'ellipse de chaque cellule. Le vent pousse le feu là où il souffle, la
   * pente vers le haut ; les deux poussées s'ajoutent en vecteur. Leur somme
   * donne la direction de plus grande vitesse, cette vitesse, et le vent
   * efficace dont se tire l'allongement.
   */
  private field(elev: Float32Array): void {
    const { width: w, height: h, bed, dx } = this;
    const r0 = this.burning.r0;
    if (r0 <= 0) return;
    const phiW = windFactor(bed, midflameWind(bed.model, this.params.windKmh));
    // Vers où souffle le vent, en angle mathématique (est = 0, nord = π/2).
    const to = Math.PI / 2 - (((this.params.windFromDeg + 180) % 360) * Math.PI) / 180;
    const wx = phiW * Math.cos(to);
    const wy = phiW * Math.sin(to);
    // La mer, telle que la crue la reconnaît (ADR 0103) : une nappe d'un seul tenant à l'altitude zéro ou dessous.
    // Une cuvette isolée à zéro, défaut courant du relief en plaine basse, est un sol comme un autre : elle brûle.
    const sea = seaMask(elev, w, h, dx);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const z = elev[i];
        // Inconnue, ou en mer : ne brûle pas.
        if (z !== z || sea[i] === 1) continue;
        // Le gradient du relief, par différences centrées ; au bord ou contre une cellule inconnue, d'un seul côté.
        const e = x + 1 < w && elev[i + 1] === elev[i + 1] ? elev[i + 1] : z;
        const o = x > 0 && elev[i - 1] === elev[i - 1] ? elev[i - 1] : z;
        const s = y + 1 < h && elev[i + w] === elev[i + w] ? elev[i + w] : z;
        const nn = y > 0 && elev[i - w] === elev[i - w] ? elev[i - w] : z;
        const gx = (e - o) / (2 * dx);
        const gy = (nn - s) / (2 * dx);
        const tan = Math.hypot(gx, gy);
        // La pente pousse vers le haut : dans le sens du gradient. Bornée à 45°, au-delà le modèle n'a pas été mesuré.
        const phiS = slopeFactor(bed, Math.min(1, tan));
        const sx = tan > 0 ? (phiS * gx) / tan : 0;
        const sy = tan > 0 ? (phiS * gy) / tan : 0;
        const vx = wx + sx;
        const vy = wy + sy;
        const phi = Math.hypot(vx, vy);
        const ecc = eccentricity(lengthToBreadth(windOfFactor(bed, phi)));
        this.num[i] = r0 * (1 + phi) * (1 - ecc);
        if (phi > 0) {
          this.ex[i] = (ecc * vx) / phi;
          this.ey[i] = (ecc * vy) / phi;
        }
      }
    }
  }

  private push(t: number, i: number): void {
    const T = this.heapT;
    const I = this.heapI;
    T.push(t);
    I.push(i);
    let k = T.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (T[p] <= T[k]) break;
      [T[p], T[k]] = [T[k], T[p]];
      [I[p], I[k]] = [I[k], I[p]];
      k = p;
    }
  }

  private pop(): number {
    const T = this.heapT;
    const I = this.heapI;
    const top = I[0];
    const lastT = T.pop() as number;
    const lastI = I.pop() as number;
    if (T.length > 0) {
      T[0] = lastT;
      I[0] = lastI;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < T.length && T[l] < T[m]) m = l;
        if (r < T.length && T[r] < T[m]) m = r;
        if (m === k) break;
        [T[m], T[k]] = [T[k], T[m]];
        [I[m], I[k]] = [I[k], I[m]];
        k = m;
      }
    }
    return top;
  }

  /** Règle au plus `budget` cellules ; rend `true` quand tout est réglé ou que l'horizon est dépassé. */
  run(budget: number): boolean {
    if (this.done) return true;
    const { width: w, height: h, arrival, rate, settled, num, ex, ey, dx, voisines } = this;
    let reglees = 0;
    while (this.heapT.length > 0 && reglees < budget) {
      const t = this.heapT[0];
      const c = this.pop();
      if (settled[c]) continue;
      if (t > this.horizonMin) {
        this.done = true;
        return true;
      }
      settled[c] = 1;
      reglees++;
      this.cells++;
      if (t > this.maxArrival) this.maxArrival = t;
      const cx = c % w;
      const cy = (c - cx) / w;
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) this.truncated = true;
      for (let k = 0; k < voisines.length; k++) {
        const v = voisines[k];
        const nx = cx + v.ox;
        const ny = cy + v.oy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (settled[nIdx] || num[nIdx] <= 0) continue;
        // Le trajet, cellule après cellule : chacune est franchie à la vitesse que son ellipse donne dans cette direction.
        // Une cellule qui ne brûle pas l'arrête : le feu ne saute pas.
        const path = v.path;
        const pas = path.length / 2;
        let lent = 1 / (num[c] / (1 - (v.cx * ex[c] + v.sy * ey[c])));
        let somme = 0;
        let coupe = false;
        for (let q = 0; q < path.length; q += 2) {
          const i = (cy + path[q + 1]) * w + cx + path[q];
          if (num[i] <= 0) {
            coupe = true;
            break;
          }
          const ici = (1 - (v.cx * ex[i] + v.sy * ey[i])) / num[i];
          somme += (lent + ici) / 2;
          lent = ici;
        }
        if (coupe) continue;
        const dist = v.d * dx;
        const dt = (dist / pas) * somme;
        const nt = t + dt;
        if (nt < arrival[nIdx]) {
          arrival[nIdx] = nt;
          // La vitesse du front en arrivant : celle de cette cellule, dans la direction d'où il vient.
          rate[nIdx] = 1 / lent;
          this.push(nt, nIdx);
        }
      }
    }
    if (this.heapT.length === 0) this.done = true;
    return this.done;
  }

  /** La flamme (m) du front à son passage sur une cellule ; 0 si elle n'est pas atteinte. */
  flameAt(i: number): number {
    return this.arrival[i] <= this.horizonMin ? flameLength(firelineIntensity(this.burning.heatKj, this.rate[i])) : 0;
  }

  /** La boîte (px, bornes hautes exclusives) des cellules atteintes avant l'horizon, ou `null`. */
  box(): PixelBox | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const { width: w, arrival, horizonMin } = this;
    for (let i = 0; i < arrival.length; i++) {
      if (arrival[i] > horizonMin) continue;
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  }
}
