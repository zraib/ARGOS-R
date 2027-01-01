// ============================================================================
// IRIS — une simulation de feu de forêt qui court : heures d'arrivée, puis images
//
// Deux temps : le calcul des heures d'arrivée (par tranches, la main rendue
// entre deux), puis les instantanés sur l'horizon. Chaque cellule y porte la
// classe de flamme du front à son passage, ce que les secours pouvaient en
// faire, et dit si le front y est encore. Chaque image note aussi le périmètre
// du feu, la surface brûlée hors de portée des moyens au sol, et les hôpitaux,
// unités, abris et villes que le front vient d'atteindre. Tout reste sur le
// poste.
// ============================================================================

import { gridPixel, type DemGrid } from "@/lib/flood/grid";
import { flameClass } from "@/lib/fire/rothermel";
import { FireSpread, type FireSetup } from "@/lib/fire/spread";
import { now, poiCells, souffle, type PixelBox, type SpreadFrame, type SpreadImpact, type SpreadPoi, type SpreadRun } from "@/lib/sim/spread";

/**
 * La valeur d'une cellule dans une image : 1 à 4, brûlée, par classe de flamme
 * au passage du front ; 5 à 8, la même classe, le front y est encore.
 */
export const FIRE_FRONT = 4;
/** Le front est « encore là » tant que la cellule a brûlé depuis moins que cela (min), ou qu'un pas d'image. */
const FRONT_MIN = 5;

export interface FireFrame extends SpreadFrame {
  /** Le tour du feu (km). */
  perimeterKm: number;
  /** Surface brûlée par des flammes de plus de 2,4 m, que les moyens au sol ne tiennent pas de face (km²). */
  beyondKm2: number;
}

/** L'état d'une cellule à l'instant `tMin` : 0 intacte, sa classe de flamme, plus `FIRE_FRONT` tant que le front y est. */
export function fireState(arrivalMin: number, tMin: number, frontMin: number, cls: number): number {
  const age = tMin - arrivalMin;
  if (age < 0) return 0;
  return age < frontMin ? cls + FIRE_FRONT : cls;
}

export interface FireRunInit {
  grid: DemGrid;
  cellMeters: number;
  /** Le point d'allumage, sur la carte et sur la grille. */
  origin: [number, number];
  seedPx: number;
  seedPy: number;
  /** L'hypothèse jouée : le calcul la garde, pour que ce qu'on enregistre soit ce qui a été calculé. */
  setup: FireSetup;
  horizonS: number;
  frameEveryS: number;
  pois: readonly SpreadPoi[];
}

/** Une simulation de feu en cours ou finie : ses images, ses impacts, son état. Mutable, partagée par référence. */
export class FireRun implements SpreadRun<FireFrame> {
  readonly grid: DemGrid;
  readonly spread: FireSpread;
  readonly frames: FireFrame[] = [];
  readonly impacts: SpreadImpact[] = [];
  readonly nFrames: number;
  readonly horizonS: number;
  readonly frameEveryS: number;
  readonly frontMin: number;
  readonly seed: { px: number; py: number };
  readonly origin: [number, number];
  readonly setup: FireSetup;
  readonly controller = new AbortController();
  /** La boîte des cellules atteintes à l'horizon, et leur classe de flamme ; posées quand les heures d'arrivée sont calculées. */
  box: PixelBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private classes = new Uint8Array(0);
  done = false;
  aborted = false;
  private readonly pois: { poi: SpreadPoi; i: number }[];
  private readonly reached = new Set<string>();

  constructor(init: FireRunInit) {
    this.grid = init.grid;
    this.horizonS = init.horizonS;
    this.frameEveryS = init.frameEveryS;
    this.nFrames = Math.floor(init.horizonS / init.frameEveryS + 1e-6) + 1;
    this.frontMin = Math.max(FRONT_MIN, init.frameEveryS / 60);
    this.seed = { px: init.seedPx, py: init.seedPy };
    this.origin = init.origin;
    this.setup = init.setup;
    this.spread = new FireSpread(init.grid, init.cellMeters, init.seedPx, init.seedPy, init.setup, init.horizonS / 60);
    this.pois = poiCells(init.grid, init.pois, gridPixel);
    this.frames.push({ t: 0, x0: 0, y0: 0, w: 0, h: 0, data: new Uint8Array(0), area: 0, perimeterKm: 0, beyondKm2: 0 });
  }

  get head(): number {
    return this.frames.length - 1;
  }

  /** Le front a-t-il touché un bord de la grille ? L'emprise est alors tronquée. */
  get truncated(): boolean {
    return this.spread.truncated;
  }

  /** Les heures d'arrivée sont calculées : la boîte finale et la classe de flamme de chaque cellule. */
  settle(): void {
    this.box = this.spread.box() ?? { x0: 0, y0: 0, x1: 0, y1: 0 };
    const { x0, y0, x1, y1 } = this.box;
    const w = x1 - x0;
    this.classes = new Uint8Array(w * (y1 - y0));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const flame = this.spread.flameAt(y * this.grid.width + x);
        if (flame > 0) this.classes[(y - y0) * w + (x - x0)] = flameClass(flame);
      }
    }
  }

  /** L'instantané de l'instant `t` (s) sur la boîte finale, et les points que le front vient d'atteindre. */
  capture(t: number): void {
    const { arrival, dx } = this.spread;
    const { x0, y0, x1, y1 } = this.box;
    const gw = this.grid.width;
    const tMin = t / 60;
    const w = x1 - x0;
    const h = y1 - y0;
    const data = new Uint8Array(w * h);
    let touchees = 0;
    let loin = 0;
    let bords = 0;
    for (let y = 0; y < h; y++) {
      const ligne = (y0 + y) * gw + x0;
      for (let x = 0; x < w; x++) {
        const i = ligne + x;
        if (arrival[i] > tMin) continue;
        const cls = this.classes[y * w + x];
        data[y * w + x] = fireState(arrival[i], tMin, this.frontMin, cls);
        touchees++;
        if (cls >= 3) loin++;
        // Les côtés qui donnent sur du non brûlé : le tour du feu. Hors de la boîte, rien n'a brûlé.
        if (x === 0 || arrival[i - 1] > tMin) bords++;
        if (x === w - 1 || arrival[i + 1] > tMin) bords++;
        if (y === 0 || arrival[i - gw] > tMin) bords++;
        if (y === h - 1 || arrival[i + gw] > tMin) bords++;
      }
    }
    const km2 = (dx * dx) / 1e6;
    // Un tour suivi le long des côtés des cellules est plus long que la courbe qu'il approche, d'un facteur 4/π en moyenne.
    this.frames.push({ t, x0, y0, w, h, data, area: touchees * km2, perimeterKm: (bords * dx * Math.PI) / 4 / 1000, beyondKm2: loin * km2 });
    for (const { poi, i } of this.pois) {
      if (this.reached.has(poi.id) || arrival[i] > tMin) continue;
      this.reached.add(poi.id);
      this.impacts.push({ ...poi, reachedAt: Math.round(arrival[i] * 60), value: Math.round(this.spread.flameAt(i) * 10) / 10 });
    }
  }

  /** La surface brûlée (km²) par classe de flamme, à l'horizon. */
  areaByClass(): [number, number, number, number] {
    const out: [number, number, number, number] = [0, 0, 0, 0];
    const km2 = (this.spread.dx * this.spread.dx) / 1e6;
    for (let k = 0; k < this.classes.length; k++) if (this.classes[k] > 0) out[this.classes[k] - 1] += km2;
    return out;
  }

  abort(): void {
    this.controller.abort();
  }
}

/**
 * Fait courir la simulation : les heures d'arrivée par tranches de `budgetMs`,
 * puis une image par échéance. `onFrame` est appelé quand de nouvelles images
 * sont là, et une dernière fois à la fin, ou à l'arrêt demandé.
 */
export async function driveFireRun(run: FireRun, onFrame: (run: FireRun) => void, budgetMs = 12): Promise<void> {
  const { spread, controller } = run;
  while (!spread.done && !controller.signal.aborted) {
    const t0 = now();
    while (now() - t0 < budgetMs && !spread.run(400)) {
      /* la tranche continue */
    }
    await souffle();
  }
  if (!controller.signal.aborted) {
    run.settle();
    let t0 = now();
    for (let k = 1; k < run.nFrames && !controller.signal.aborted; k++) {
      run.capture(k * run.frameEveryS);
      if (now() - t0 >= budgetMs) {
        onFrame(run);
        await souffle();
        t0 = now();
      }
    }
  }
  run.aborted = controller.signal.aborted;
  run.done = !run.aborted;
  onFrame(run);
}
