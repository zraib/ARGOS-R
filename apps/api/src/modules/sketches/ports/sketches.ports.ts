// ============================================================================
// IRIS — ports des croquis : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { SketchesState } from "@/modules/sketches/domain/sketches";

export interface SketchesStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): SketchesState;
  save(state: SketchesState): void;
}
export const SKETCHES_STORE = Symbol("SKETCHES_STORE");

export interface SketchIncidents {
  /** L'opération se conduit encore : ses croquis sont sur la carte. */
  isOpen(incidentId: string): boolean;
  /**
   * Le nom d'un moyen militaire que ce texte cite et que les civils qui le
   * liront ne voient pas : ceux de l'opération, ou tous.
   */
  hiddenNameIn(incidentId: string | undefined, text: string): string | undefined;
}
export const SKETCH_INCIDENTS = Symbol("SKETCH_INCIDENTS");

export interface SketchDirectory {
  nameOf(username: string): string;
}
export const SKETCH_DIRECTORY = Symbol("SKETCH_DIRECTORY");

/** Un croquis a changé : les cartes ouvertes relisent, personne n'est alerté. */
export interface SketchEvents {
  changed(): void;
}
export const SKETCH_EVENTS = Symbol("SKETCH_EVENTS");

export interface SketchClock {
  now(): Date;
}
export const SKETCH_CLOCK = Symbol("SKETCH_CLOCK");
