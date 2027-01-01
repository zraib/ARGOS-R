// ============================================================================
// IRIS — la propagation d'un tsunami au large
//
// Au large, un tsunami est une onde longue : sa longueur d'onde (des dizaines
// de kilomètres) dépasse de loin la profondeur, et sa hauteur (un mètre) est
// infime devant elle. Les équations linéaires de Saint-Venant la décrivent
// alors ; sa vitesse ne dépend que du fond, √(g·h) : 800 km/h par 5 000 m,
// 110 km/h par 100 m. C'est le modèle des codes opérationnels au large
// (TUNAMI-N1, Goto et al. 1997 ; COMCOT en mode linéaire, Liu et al. 1998).
//
// Le schéma est le leur : grille décalée (la surface au centre des cellules,
// les débits sur leurs faces), saute-mouton en temps. La grille est celle de
// la carte (Mercator) : une cellule est carrée, et rétrécit vers le nord. Le
// volume d'eau se conserve exactement ; la côte est un mur ; les bords du
// domaine laissent sortir l'onde.
//
// Ce que ce modèle NE fait PAS : ni déferlement, ni inondation à terre, ni
// résonance d'un port. Deux kilomètres de maille ne voient pas un port. Il
// n'a pas non plus de frottement : la côte renvoie toute l'onde, et l'énergie
// ne quitte le domaine que par ses bords. Les premières vagues sont justes ;
// celles qui suivent, des heures après, sont des majorants. La hauteur au
// rivage se lit dans `coast.ts`, pas ici. Pur.
// ============================================================================

import { EARTH_RADIUS, GRAVITY, cellAngle, rowLatitudes, type BathyGrid } from "@/lib/tsunami/bathy";

/**
 * En dessous d'un nanomètre, la mer est au repos. En avant du front, le schéma
 * laisse une traîne qui décroît sans fin ; la couper évite au processeur des
 * nombres si petits qu'il les calcule cent fois plus lentement, et ne retire
 * rien de mesurable au volume d'eau.
 */
const STILL = 1e-9;

export interface CellWindow {
  i0: number;
  i1: number;
  j0: number;
  j1: number;
}

export class TsunamiSolver {
  readonly width: number;
  readonly height: number;
  readonly depth: Float32Array;
  /** Écart de la surface au repos (m), par cellule. */
  readonly eta: Float32Array;
  /** La plus haute crête vue en chaque cellule (m). */
  readonly peak: Float32Array;
  /** Côté d'une cellule (m), ligne par ligne. */
  readonly cell: Float64Array;
  /** Pas de temps (s) : fixé par la cellule la plus petite et le fond le plus profond. */
  readonly dt: number;
  t = 0;
  steps = 0;

  /** Débit par mètre à travers la face EST de chaque cellule, et sa face SUD (déjà multiplié par le cosinus de la face). */
  private readonly m: Float32Array;
  private readonly n: Float32Array;
  /** Ce que vaut g·h·dt/côté sur chaque face ; 0 : un mur. */
  private readonly ge: Float32Array;
  private readonly gs: Float32Array;
  private readonly a: Float64Array;
  private readonly b: Float64Array;
  /** Les suites de cellules de mer de chaque ligne (première et dernière colonne), et où commencent celles d'une ligne. */
  private readonly runs: Int32Array;
  private readonly rowRuns: Int32Array;
  /** La fenêtre des cellules que l'onde a pu atteindre : le calcul ne visite qu'elle. */
  private win: CellWindow;

  constructor(grid: BathyGrid, cfl = 0.8) {
    const { width: w, height: h, depth } = grid;
    this.width = w;
    this.height = h;
    this.depth = depth;
    const n = w * h;
    this.eta = new Float32Array(n);
    this.peak = new Float32Array(n);
    this.m = new Float32Array(n);
    this.n = new Float32Array(n);
    this.ge = new Float32Array(n);
    this.gs = new Float32Array(n);
    this.a = new Float64Array(h);
    this.b = new Float64Array(h);
    this.cell = new Float64Array(h);

    const step = EARTH_RADIUS * cellAngle(grid);
    const { centre } = rowLatitudes(grid);
    let smallest = Infinity;
    for (let j = 0; j < h; j++) {
      this.cell[j] = step * Math.cos(centre[j]);
      if (this.cell[j] < smallest) smallest = this.cell[j];
    }
    let deepest = 1;
    for (let k = 0; k < n; k++) if (depth[k] > deepest) deepest = depth[k];
    this.dt = (cfl * smallest) / Math.sqrt(2 * GRAVITY * deepest);

    for (let j = 0; j < h; j++) {
      this.a[j] = this.dt / this.cell[j];
      this.b[j] = this.dt / (this.cell[j] * Math.cos(centre[j]));
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        const here = depth[k];
        if (here <= 0) continue;
        if (i < w - 1 && depth[k + 1] > 0) this.ge[k] = (GRAVITY * 0.5 * (here + depth[k + 1]) * this.dt) / this.cell[j];
        // Sur une face sud, le cosinus du débit et celui du côté s'annulent.
        if (j < h - 1 && depth[k + w] > 0) this.gs[k] = (GRAVITY * 0.5 * (here + depth[k + w]) * this.dt) / step;
      }
    }
    const runs: number[] = [];
    this.rowRuns = new Int32Array(h + 1);
    for (let j = 0; j < h; j++) {
      this.rowRuns[j] = runs.length;
      for (let i = 1; i < w - 1; i++) {
        if (depth[j * w + i] <= 0) continue;
        const from = i;
        while (i < w - 2 && depth[j * w + i + 1] > 0) i++;
        runs.push(from, i);
      }
    }
    this.rowRuns[h] = runs.length;
    this.runs = Int32Array.from(runs);
    this.win = { i0: 1, i1: w - 2, j0: 1, j1: h - 2 };
  }

  /** Restreint le calcul à la fenêtre où la surface est dérangée ; elle s'élargit ensuite d'une cellule par pas. */
  focus(win: CellWindow): void {
    const { width: w, height: h } = this;
    this.win = { i0: Math.max(1, win.i0), i1: Math.min(w - 2, win.i1), j0: Math.max(1, win.j0), j1: Math.min(h - 2, win.j1) };
  }

  get window(): Readonly<CellWindow> {
    return this.win;
  }

  /** Un pas de temps. */
  step(): void {
    const { width: w, height: h, eta, m, n, ge, gs, a, b, peak, win, runs, rowRuns } = this;
    if (win.i0 > 1) win.i0--;
    if (win.i1 < w - 2) win.i1++;
    if (win.j0 > 1) win.j0--;
    if (win.j1 < h - 2) win.j1++;
    const { i0, i1, j0, j1 } = win;

    // Les débits puis la surface, en un seul passage : la pente de la surface
    // pousse l'eau à travers chaque face, et une cellule gagne ce qui entre
    // moins ce qui sort. Une cellule peut prendre sa nouvelle hauteur dès que
    // ses quatre faces ont leur débit, car aucune face encore à calculer ne lit
    // l'ancienne. Une face de terre a un coefficient nul : la terre reste à zéro
    // sans qu'on la teste.
    for (let k = (j0 - 1) * w + i0, end = (j0 - 1) * w + i1; k <= end; k++) n[k] -= gs[k] * (eta[k + w] - eta[k]);
    for (let j = j0; j <= j1; j++) {
      const aj = a[j];
      const bj = b[j];
      const row = j * w;
      const west = row + i0 - 1;
      m[west] -= ge[west] * (eta[west + 1] - eta[west]);
      // Seulement les cellules de mer : la terre, près de la moitié de la grille, n'a rien à calculer.
      for (let r = rowRuns[j]; r < rowRuns[j + 1]; r += 2) {
        const from = runs[r] > i0 ? runs[r] : i0;
        const to = runs[r + 1] < i1 ? runs[r + 1] : i1;
        for (let k = row + from, end = row + to; k <= end; k++) {
          const here = eta[k];
          m[k] -= ge[k] * (eta[k + 1] - here);
          n[k] -= gs[k] * (eta[k + w] - here);
          const e = here - aj * (m[k] - m[k - 1]) - bj * (n[k] - n[k - w]);
          if (e < STILL && e > -STILL) {
            eta[k] = 0;
            continue;
          }
          eta[k] = e;
          if (e > peak[k]) peak[k] = e;
        }
      }
    }

    // 3. Les bords du domaine : l'onde qui les atteint sort, à sa vitesse, sans revenir.
    if (i0 === 1) for (let j = j0; j <= j1; j++) this.leave(j * w, 1, a[j]);
    if (i1 === w - 2) for (let j = j0; j <= j1; j++) this.leave(j * w + w - 1, -1, a[j]);
    if (j0 === 1) for (let i = i0; i <= i1; i++) this.leave(i, w, a[0]);
    if (j1 === h - 2) for (let i = i0; i <= i1; i++) this.leave((h - 1) * w + i, -w, a[h - 1]);

    this.t += this.dt;
    this.steps++;
  }

  /** Une cellule du bord suit sa voisine de l'intérieur avec le retard de l'onde (condition de Sommerfeld). */
  private leave(k: number, inward: number, ratio: number): void {
    const here = this.depth[k];
    if (here <= 0 || this.depth[k + inward] <= 0) return;
    const r = Math.min(1, Math.sqrt(GRAVITY * here) * ratio);
    this.eta[k] += r * (this.eta[k + inward] - this.eta[k]);
  }

  /** Volume d'eau au-dessus du repos (m³) : nul pour une source qui ne fait que déplacer l'eau, constant dans un bassin fermé. */
  volume(): number {
    const { width: w, height: h, eta, cell } = this;
    let v = 0;
    for (let j = 0; j < h; j++) {
      let row = 0;
      for (let i = 0; i < w; i++) row += eta[j * w + i];
      v += row * cell[j] * cell[j];
    }
    return v;
  }
}
