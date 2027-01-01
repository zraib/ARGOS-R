// ============================================================================
// IRIS — ports du briefing : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { Briefing, BriefingsState } from "@/modules/briefings/domain/briefings";

export interface BriefingsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): BriefingsState;
  save(state: BriefingsState): void;
}
export const BRIEFINGS_STORE = Symbol("BRIEFINGS_STORE");

export interface BriefingsIncidents {
  /** L'opération se conduit encore : un briefing s'y signe. */
  isOpen(incidentId: string): boolean;
  /** Les moyens militaires que ce texte nomme et que les civils de cette opération ne voient pas. */
  hiddenNamesIn(incidentId: string, text: string): string[];
}
export const BRIEFINGS_INCIDENTS = Symbol("BRIEFINGS_INCIDENTS");

export interface BriefingsDirectory {
  nameOf(username: string): string;
}
export const BRIEFINGS_DIRECTORY = Symbol("BRIEFINGS_DIRECTORY");

export interface BriefingsEvents {
  /** Signé : ceux qui conduisent l'opération de ce côté l'apprennent. */
  fixed(briefing: Briefing): void;
  /** Donné : l'autre côté l'apprend. */
  given(briefing: Briefing): void;
  /** Les écrans ouverts relisent, personne n'est alerté. */
  changed(): void;
}
export const BRIEFINGS_EVENTS = Symbol("BRIEFINGS_EVENTS");

export interface BriefingsClock {
  now(): Date;
}
export const BRIEFINGS_CLOCK = Symbol("BRIEFINGS_CLOCK");
