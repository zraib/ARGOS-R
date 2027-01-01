// ============================================================================
// IRIS — un tsunami qui se calcule : la source, les heures, puis la vague
//
// Trois temps. La faille déforme le fond (Okada) et la surface de la mer
// prend cette forme. Le front part de là : son heure d'arrivée devant chaque
// ville et les lignes d'égale heure se calculent tout de suite (`travel.ts`).
// Puis l'onde se propage (`swe.ts`) ; on en garde une image à intervalles
// réguliers, et l'on relève de combien elle monte devant chaque ville. À la
// fin : le niveau du message le long de la côte.
//
// Le calcul tient sur le poste, par tranches : dans un fil à part quand le
// navigateur en donne un (`remote.ts`), et la vague se voit avancer pendant
// qu'elle se calcule.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import type { SpreadFrame, SpreadImpact, SpreadRun } from "@/lib/sim/spread";
import { cellLngLat, displayGrid, type BathyGrid } from "@/lib/tsunami/bathy";
import { COAST_POINTS, cellOf, levelOf, median, shoreCells, shoreFactor, shoreNear, type CoastPoint, type TsunamiLevel } from "@/lib/tsunami/coast";
import { planeOf, seafloorAt, type TsunamiSource } from "@/lib/tsunami/source";
import { TsunamiSolver } from "@/lib/tsunami/swe";
import { TravelField } from "@/lib/tsunami/travel";

/** Une image garde une cellule pour 2 × 2 cellules de calcul. */
export const FRAME_FACTOR = 2;
/** Nombre d'images sur l'horizon. */
export const FRAME_COUNT = 120;

export interface TsunamiFrame extends SpreadFrame {
  /** La plus haute crête en mer à cet instant (m). */
  crest: number;
}

/** Ce que l'onde fait devant une ville du littoral. */
export interface CoastReading extends CoastPoint {
  /** Les cellules du rivage où on la lit ; vide : la ville est hors du domaine. */
  cells: number[];
  /** Secondes entre le séisme et la première onde ; `null` : la mer n'y mène pas, ou pas encore calculé. */
  arrivalS: number | null;
  /** Hauteur attendue au rivage (m), telle que le calcul la donne jusqu'ici. */
  heightM: number;
  level: TsunamiLevel;
}

/** Où en est le calcul. */
export type TsunamiPhase = "source" | "travel" | "wave" | "done";

/** Un point du trait de côte et son niveau. */
export interface ShoreMark {
  ll: [number, number];
  heightM: number;
  level: TsunamiLevel;
}

/** Une ligne d'égale heure d'arrivée. */
export interface Isochrone {
  minutes: number;
  segments: [[number, number], [number, number]][];
  /** Où poser son étiquette. */
  label: [number, number] | null;
}

/** La valeur d'une image au repos : au-dessus, une crête ; en dessous, un creux. */
export const ETA_REST = 128;
/**
 * L'écart de surface (m) qui sature les couleurs. Il est le même pour toutes
 * les sources : un mètre a la même couleur d'un calcul à l'autre, et la
 * légende peut le dire.
 */
export const ETA_FULL_M = 3;

/** La valeur d'une image pour un écart de surface : 128 au repos, au-dessus pour une crête, en dessous pour un creux. */
export function encodeEta(eta: number, scale: number): number {
  const s = Math.sqrt(Math.min(1, Math.abs(eta) / scale));
  return Math.max(1, Math.min(255, Math.round(128 + (eta < 0 ? -127 : 127) * s)));
}

/** L'écart de surface (m) que porte une valeur d'image. */
export function decodeEta(value: number, scale: number): number {
  const s = (value - 128) / 127;
  return Math.sign(s) * s * s * scale;
}

/** Ce que l'écran lit d'un calcul, qu'il tourne sur place ou dans un fil à part (`remote.ts`). */
export interface TsunamiView extends SpreadRun<TsunamiFrame> {
  readonly source: TsunamiSource;
  readonly coast: CoastReading[];
  /** Déformation initiale : la plus haute bosse et le plus profond creux (m). */
  readonly uplift: number;
  readonly subsidence: number;
  readonly shore: ShoreMark[];
  readonly isochrones: Isochrone[];
  /** La source a-t-elle dérangé la mer ? Faux quand elle est à terre ou hors du domaine. */
  readonly wet: boolean;
  readonly phase: TsunamiPhase;
}

export class TsunamiRun implements TsunamiView {
  readonly grid: DemGrid;
  readonly solver: TsunamiSolver;
  readonly frames: TsunamiFrame[] = [];
  readonly impacts: SpreadImpact[] = [];
  readonly nFrames = FRAME_COUNT + 1;
  readonly frameEveryS: number;
  readonly coast: CoastReading[];
  readonly controller = new AbortController();
  /** Déformation initiale : la plus haute bosse et le plus profond creux (m). */
  uplift = 0;
  subsidence = 0;
  /** L'écart qui sature la palette (m). */
  readonly scale = ETA_FULL_M;
  shore: ShoreMark[] = [];
  isochrones: Isochrone[] = [];
  /** La source a-t-elle dérangé la mer ? Faux quand elle est à terre ou hors du domaine. */
  wet = false;
  phase: TsunamiPhase = "source";
  /** L'heure d'arrivée du front en chaque cellule (s) ; `null` tant qu'elle n'est pas calculée. */
  travel: TravelField | null = null;
  done = false;
  aborted = false;
  /** Les cellules de la zone soulevée : c'est de là que part le front. */
  private seeds: number[] = [];

  constructor(
    readonly bathy: BathyGrid,
    readonly source: TsunamiSource,
    readonly horizonS: number,
    points: readonly CoastPoint[] = COAST_POINTS,
  ) {
    this.grid = displayGrid(bathy, FRAME_FACTOR);
    this.solver = new TsunamiSolver(bathy);
    this.frameEveryS = horizonS / FRAME_COUNT;
    this.coast = points.map((p) => ({ ...p, cells: shoreNear(bathy, p.ll[0], p.ll[1]), arrivalS: null, heightM: 0, level: "information" as const }));
  }

  get head(): number {
    return this.frames.length - 1;
  }

  /**
   * Pose la source sur la mer, ligne par ligne. La surface prend la forme du
   * fond soulevé ; là où le fond penche, son déplacement horizontal pousse
   * l'eau lui aussi (Tanioka et Satake 1996). Rend les lignes restantes.
   */
  *disturb(): Generator<number> {
    const { bathy, source, solver } = this;
    const { width: w, height: h, depth } = bathy;
    const centre = cellOf(bathy, source.ll[0], source.ll[1]);
    const plane = planeOf(source);
    if (!centre) {
      // La faille est hors de la grille : rien à calculer, et l'écran le dit.
      this.capture(0);
      return;
    }
    // Au-delà de cette distance, le fond ne bouge plus que de quelques millimètres.
    const reachM = 2.5 * Math.max(plane.length, plane.width) + 150e3;
    const cx = centre.px;
    const cy = centre.py;
    const span = Math.ceil(reachM / solver.cell[cy]);
    const j0 = Math.max(1, cy - span);
    const j1 = Math.min(h - 2, cy + span);
    const i0 = Math.max(1, cx - span);
    const i1 = Math.min(w - 2, cx + span);
    const win = { i0: w, i1: -1, j0: h, j1: -1 };
    for (let j = j0; j <= j1; j++) {
      const side = solver.cell[j];
      for (let i = i0; i <= i1; i++) {
        const k = j * w + i;
        if (depth[k] <= 0) continue;
        const [lng, lat] = cellLngLat(bathy, i, j);
        const [east, north, up] = seafloorAt(source, plane, lng, lat);
        let lift = up;
        // Pente du fond, entre cellules de mer seulement ; bornée, une falaise de grille n'est pas une pente.
        if (depth[k - 1] > 0 && depth[k + 1] > 0) lift += east * Math.max(-0.3, Math.min(0.3, (depth[k + 1] - depth[k - 1]) / (2 * side)));
        if (depth[k - w] > 0 && depth[k + w] > 0) lift += north * Math.max(-0.3, Math.min(0.3, (depth[k - w] - depth[k + w]) / (2 * side)));
        if (Math.abs(lift) < 1e-3) continue;
        solver.eta[k] = lift;
        if (lift > this.uplift) this.uplift = lift;
        if (lift < this.subsidence) this.subsidence = lift;
        if (i < win.i0) win.i0 = i;
        if (i > win.i1) win.i1 = i;
        if (j < win.j0) win.j0 = j;
        if (j > win.j1) win.j1 = j;
      }
      yield j1 - j;
    }
    this.wet = win.i1 >= 0;
    if (this.wet) {
      solver.focus(win);
      // La zone de la source : là où la mer a bougé d'un dixième de sa plus grande déformation. Le front part de là.
      const born = 0.1 * Math.max(this.uplift, -this.subsidence);
      for (let j = win.j0; j <= win.j1; j++) {
        for (let i = win.i0; i <= win.i1; i++) {
          const k = j * w + i;
          const lift = solver.eta[k];
          if (lift > solver.peak[k]) solver.peak[k] = lift;
          if (Math.abs(lift) >= born) this.seeds.push(k);
        }
      }
    }
    this.capture(0);
  }

  /**
   * Dépose l'image de l'instant `t` et relève ce que l'onde fait devant chaque
   * ville. L'image ne couvre que la fenêtre que l'onde a pu atteindre : les
   * premières sont petites.
   */
  capture(t: number): void {
    const { solver, grid } = this;
    const { width: w, eta, depth } = solver;
    const win = solver.window;
    const x0 = Math.max(0, Math.floor(win.i0 / FRAME_FACTOR));
    const y0 = Math.max(0, Math.floor(win.j0 / FRAME_FACTOR));
    const fw = this.wet ? Math.min(grid.width, Math.floor(win.i1 / FRAME_FACTOR) + 1) - x0 : 0;
    const fh = this.wet ? Math.min(grid.height, Math.floor(win.j1 / FRAME_FACTOR) + 1) - y0 : 0;
    const data = new Uint8Array(fw * fh);
    let crest = 0;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        // La moyenne des cellules de mer du bloc : une image lisse, sans le grain de la maille.
        let sum = 0;
        let sea = 0;
        for (let dy = 0; dy < FRAME_FACTOR; dy++) {
          const k0 = ((y0 + y) * FRAME_FACTOR + dy) * w + (x0 + x) * FRAME_FACTOR;
          for (let dx = 0; dx < FRAME_FACTOR; dx++) {
            if (depth[k0 + dx] <= 0) continue;
            sea++;
            const e = eta[k0 + dx];
            sum += e;
            if (e > crest) crest = e;
          }
        }
        if (sea > 0) data[y * fw + x] = encodeEta(sum / sea, this.scale);
      }
    }
    this.frames.push({ t, x0, y0, w: fw, h: fh, data, area: 0, crest });
    this.readCoast();
  }

  /** Le front : son heure d'arrivée partout en mer. Rend `true` quand c'est fait, et pose alors les heures des villes et les lignes d'égale heure. */
  route(budget: number): boolean {
    this.travel ??= new TravelField(this.bathy, this.solver.cell, this.seeds);
    if (!this.travel.run(budget)) return false;
    const { time } = this.travel;
    for (const c of this.coast) {
      let first = Infinity;
      for (const k of c.cells) if (time[k] < first) first = time[k];
      c.arrivalS = Number.isFinite(first) ? Math.round(first) : null;
    }
    this.isochrones = isochronesOf(this.bathy, time, this.source.ll);
    return true;
  }

  /** La hauteur au rivage devant chaque ville, telle que le calcul la donne jusqu'ici, et les villes que la vague vient d'atteindre. */
  private readCoast(): void {
    const { peak, depth, t } = this.solver;
    for (const c of this.coast) {
      c.heightM = median(c.cells.map((k) => peak[k] * shoreFactor(depth[k])));
      c.level = levelOf(c.heightM);
      if (c.arrivalS === null || c.arrivalS > t || this.impacts.some((i) => i.id === c.id)) continue;
      this.impacts.push({ id: c.id, kind: "city", nom: c.name, ll: c.ll, reachedAt: c.arrivalS, value: c.heightM });
    }
  }

  /** À la fin : le niveau le long du trait de côte. */
  finish(): void {
    const { solver, bathy } = this;
    const w = bathy.width;
    const shore = shoreCells(bathy);
    this.shore = [];
    for (let s = 0; s < shore.length; s++) {
      const k = shore[s];
      const heightM = solver.peak[k] * shoreFactor(bathy.depth[k]);
      if (heightM < 0.05) continue;
      const x = k % w;
      this.shore.push({ ll: cellLngLat(bathy, x, (k - x) / w), heightM, level: levelOf(heightM) });
    }
    this.readCoast();
    this.phase = "done";
  }

  abort(): void {
    this.controller.abort();
  }
}

/** Les échéances des lignes d'égale heure : le quart d'heure, la demi-heure, puis toutes les demi-heures et toutes les heures. */
export function isochroneMinutes(lastS: number): number[] {
  const out: number[] = [];
  const end = lastS / 60;
  for (const m of [15, 30, 60, 90, 120]) if (m < end) out.push(m);
  for (let m = 180; m < end && m <= 480; m += 60) out.push(m);
  return out;
}

const ISO_STEP = 4;

/** Les lignes d'égale heure d'arrivée, tracées sur une grille allégée (carrés qui marchent). */
export function isochronesOf(bathy: BathyGrid, arrival: Float32Array, from: [number, number]): Isochrone[] {
  const w = Math.floor(bathy.width / ISO_STEP);
  const h = Math.floor(bathy.height / ISO_STEP);
  // L'heure d'un nœud : la plus précoce de son bloc ; NaN là où l'onde n'est pas passée.
  const node = new Float32Array(w * h).fill(NaN);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let first = Infinity;
      for (let dy = 0; dy < ISO_STEP; dy++) {
        const k0 = (y * ISO_STEP + dy) * bathy.width + x * ISO_STEP;
        for (let dx = 0; dx < ISO_STEP; dx++) if (arrival[k0 + dx] < first) first = arrival[k0 + dx];
      }
      if (Number.isFinite(first)) node[y * w + x] = first;
    }
  }
  const at = (x: number, y: number): [number, number] => cellLngLat(bathy, x * ISO_STEP + ISO_STEP / 2 - 0.5, y * ISO_STEP + ISO_STEP / 2 - 0.5);
  let last = 0;
  for (const v of node) if (v > last) last = v;
  const out: Isochrone[] = [];
  for (const minutes of isochroneMinutes(last)) {
    const level = minutes * 60;
    const segments: Isochrone["segments"] = [];
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const a = node[y * w + x];
        const b = node[y * w + x + 1];
        const c = node[(y + 1) * w + x + 1];
        const d = node[(y + 1) * w + x];
        if (a !== a || b !== b || c !== c || d !== d) continue;
        // Où la ligne coupe chaque arête du carré : haut, droite, bas, gauche.
        const cuts: [number, number][] = [];
        const cut = (v0: number, v1: number, x0: number, y0: number, x1: number, y1: number) => {
          if (v0 < level === v1 < level) return;
          const f = (level - v0) / (v1 - v0);
          cuts.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]);
        };
        cut(a, b, x, y, x + 1, y);
        cut(b, c, x + 1, y, x + 1, y + 1);
        cut(d, c, x, y + 1, x + 1, y + 1);
        cut(a, d, x, y, x, y + 1);
        for (let s = 0; s + 1 < cuts.length; s += 2) segments.push([at(cuts[s][0], cuts[s][1]), at(cuts[s + 1][0], cuts[s + 1][1])]);
      }
    }
    if (segments.length === 0) continue;
    out.push({ minutes, segments, label: labelSpot(segments, from) });
  }
  return out;
}

/** L'étiquette d'une ligne se pose au large, vers le sud-ouest de la source quand la ligne y passe. */
function labelSpot(segments: Isochrone["segments"], from: [number, number]): [number, number] | null {
  let best: [number, number] | null = null;
  let bestGap = Infinity;
  for (const [p, q] of segments) {
    const mid: [number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const bearing = (Math.atan2(mid[0] - from[0], mid[1] - from[1]) * 180) / Math.PI;
    const gap = Math.abs(((bearing - 225 + 540) % 360) - 180);
    if (gap < bestGap) {
      bestGap = gap;
      best = mid;
    }
  }
  return best;
}

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Rend la main au navigateur sans le délai minimal d'une minuterie : le calcul enchaîne des milliers de tranches. */
const breathe = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof MessageChannel === "undefined") {
      setTimeout(resolve, 0);
      return;
    }
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });

/**
 * Fait courir le calcul jusqu'à son horizon par tranches de `budgetMs`.
 * `onFrame` est appelé quand de nouvelles images sont là, et une dernière fois
 * à la fin, ou à l'arrêt demandé.
 */
export async function driveTsunamiRun(run: TsunamiRun, onFrame: (run: TsunamiRun) => void, budgetMs = 24): Promise<void> {
  const { solver, controller } = run;
  const stopped = () => controller.signal.aborted;
  let t0 = now();
  for (const _left of run.disturb()) {
    if (stopped()) break;
    if (now() - t0 >= budgetMs) {
      await breathe();
      t0 = now();
    }
  }
  onFrame(run);
  if (run.wet && !stopped()) {
    run.phase = "travel";
    t0 = now();
    while (!stopped() && !run.route(20_000)) {
      if (now() - t0 >= budgetMs) {
        await breathe();
        t0 = now();
      }
    }
    run.phase = "wave";
    onFrame(run);
  }
  let next = run.frameEveryS;
  while (run.wet && run.frames.length < run.nFrames && !stopped()) {
    t0 = now();
    let fresh = false;
    while (now() - t0 < budgetMs && run.frames.length < run.nFrames) {
      solver.step();
      if (solver.t >= next - 1e-6) {
        run.capture(next);
        next += run.frameEveryS;
        fresh = true;
      }
    }
    if (fresh) onFrame(run);
    await breathe();
  }
  run.aborted = stopped();
  if (!run.aborted) run.finish();
  run.done = !run.aborted;
  onFrame(run);
}
