// ============================================================================
// IRIS — ce que le fil de calcul d'une crue dit à l'écran (ADR 0103)
//
// Le calcul tourne dans un fil à part (`flood.worker.ts`) : des milliers de
// pas sur des dizaines de milliers de cellules n'ont pas à disputer l'écran à
// la carte. L'écran lui passe le relief et l'hypothèse ; le fil répond, pour
// un repérage, par l'étendue que l'eau a prise ; pour un calcul, par ses
// images à mesure qu'elles viennent, puis par son bilan. Ce module ne fait que
// dire la forme de ces messages et les fabriquer depuis un calcul. Pur.
// ============================================================================

import type { FloodFrame } from "@/lib/flood/frames";
import { TRUNCATED_SHARE, type FloodImpact, type FloodRun, type FloodRunInit, type FloodSummary } from "@/lib/flood/run";
import type { PixelBox } from "@/lib/sim/spread";

/** Ce que l'écran demande au fil : un repérage (jusqu'où l'eau va) ou le calcul lui-même. */
export interface FloodOrder {
  kind: "scout" | "run";
  init: FloodRunInit;
}

/** La réponse d'un repérage. */
export interface FloodScouted {
  type: "scouted";
  /** La boîte des cellules inondées (bornes hautes exclusives), ou `null`. */
  box: PixelBox | null;
  cellSteps: number;
  truncated: boolean;
}

/** Ce qui a changé depuis le message précédent. */
export interface FloodUpdate {
  type: "update";
  /** Les images nouvelles, dans l'ordre. */
  frames: FloodFrame[];
  impacts: FloodImpact[];
  done: boolean;
  /** Le bilan, une fois : à la fin. */
  summary: FloodSummary | null;
}

export type FloodMessage = FloodScouted | FloodUpdate;

export function scoutedOf(run: FloodRun): FloodScouted {
  const { sim } = run;
  return { type: "scouted", box: sim.ever ? { ...sim.ever } : null, cellSteps: sim.cellSteps, truncated: sim.volumeIn > 0 && sim.volumeEdge / sim.volumeIn > TRUNCATED_SHARE };
}

/** Ce qu'il reste à dire d'un calcul, et ce qui a déjà été dit. L'image de l'instant zéro, vide, n'est pas dite : l'écran la pose lui-même. */
export class FloodTeller {
  private frames = 1;

  constructor(private readonly run: FloodRun) {}

  next(): FloodUpdate {
    const { run } = this;
    const frames = run.frames.slice(this.frames);
    this.frames = run.frames.length;
    return { type: "update", frames, impacts: [...run.impacts], done: run.done, summary: run.done ? run.summary : null };
  }
}
