// ============================================================================
// IRIS — ports de la main courante : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { LogbookState } from "@/modules/logbook/domain/logbook";

export interface LogbookStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): LogbookState;
  save(state: LogbookState): void;
}
export const LOGBOOK_STORE = Symbol("LOGBOOK_STORE");

export interface LogbookIncidents {
  /** L'opération se conduit encore : sa main courante s'écrit. */
  isOpen(incidentId: string): boolean;
  /** Le moyen militaire que ce texte nomme et que les civils de cette opération ne voient pas. */
  hiddenNameIn(incidentId: string, text: string): string | undefined;
}
export const LOGBOOK_INCIDENTS = Symbol("LOGBOOK_INCIDENTS");

export interface LogbookDirectory {
  nameOf(username: string): string;
}
export const LOGBOOK_DIRECTORY = Symbol("LOGBOOK_DIRECTORY");

/** Une ligne a changé : les écrans ouverts relisent, personne n'est alerté. */
export interface LogbookEvents {
  changed(): void;
}
export const LOGBOOK_EVENTS = Symbol("LOGBOOK_EVENTS");

export interface LogbookClock {
  now(): Date;
}
export const LOGBOOK_CLOCK = Symbol("LOGBOOK_CLOCK");
