// ============================================================================
// IRIS — ce que le fil de calcul d'un tsunami dit à l'écran
//
// Le calcul tourne dans un fil à part (`tsunami.worker.ts`) : des milliers de
// pas sur un million de cellules n'ont pas à disputer l'écran à la carte. Il
// envoie d'abord de quoi poser le décor, puis, à chaque lot d'images, ce qui
// a changé. Ce module ne fait que dire la forme de ces messages et les
// fabriquer depuis un calcul ; l'écran les reçoit dans `remote.ts`. Pur.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import type { SpreadImpact } from "@/lib/sim/spread";
import type { CoastReading, Isochrone, ShoreMark, TsunamiFrame, TsunamiPhase, TsunamiRun } from "@/lib/tsunami/run";
import type { TsunamiSource } from "@/lib/tsunami/source";

/** Ce que l'écran demande au fil : une source, et jusqu'à quand jouer. */
export interface TsunamiOrder {
  source: TsunamiSource;
  horizonS: number;
}

/** Le décor : la grille des images, leur cadence, les villes du littoral. */
export interface TsunamiReady {
  type: "ready";
  grid: DemGrid;
  nFrames: number;
  frameEveryS: number;
  coast: CoastReading[];
}

/** Ce qui a changé depuis le message précédent. */
export interface TsunamiUpdate {
  type: "update";
  /** Les images nouvelles, dans l'ordre. */
  frames: TsunamiFrame[];
  phase: TsunamiPhase;
  wet: boolean;
  uplift: number;
  subsidence: number;
  coast: CoastReading[];
  impacts: SpreadImpact[];
  /** Les lignes d'égale heure, une fois : le message qui suit leur calcul. */
  isochrones: Isochrone[] | null;
  /** Le trait de côte, une fois : à la fin. */
  shore: ShoreMark[] | null;
  done: boolean;
}

/** La grille de profondeurs manque ou est illisible. */
export interface TsunamiFailed {
  type: "failed";
}

export type TsunamiMessage = TsunamiReady | TsunamiUpdate | TsunamiFailed;

export function readyOf(run: TsunamiRun): TsunamiReady {
  return { type: "ready", grid: run.grid, nFrames: run.nFrames, frameEveryS: run.frameEveryS, coast: run.coast };
}

/** Ce qu'il reste à dire d'un calcul, et ce qui a déjà été dit. */
export class TsunamiTeller {
  private frames = 0;
  private isochrones = false;
  private shore = false;

  constructor(private readonly run: TsunamiRun) {}

  next(): TsunamiUpdate {
    const { run } = this;
    const frames = run.frames.slice(this.frames);
    this.frames = run.frames.length;
    const isochrones = !this.isochrones && run.travel !== null && run.phase !== "travel" && run.phase !== "source" ? run.isochrones : null;
    if (isochrones) this.isochrones = true;
    const shore = !this.shore && run.done ? run.shore : null;
    if (shore) this.shore = true;
    return { type: "update", frames, phase: run.phase, wet: run.wet, uplift: run.uplift, subsidence: run.subsidence, coast: run.coast, impacts: run.impacts, isochrones, shore, done: run.done };
  }
}
