// ============================================================================
// IRIS — ports des tracés : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { Tracing, TracingsState, TracingStepKind } from "@/modules/tracings/domain/tracings";

export interface TracingsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): TracingsState;
  save(state: TracingsState): void;
}
export const TRACINGS_STORE = Symbol("TRACINGS_STORE");

/** Celui qui agit, tel que la session le donne. */
export interface TracingUser {
  username: string;
  role: string;
}

export interface TracingIncidents {
  /** On ne trace que pour une opération en cours. */
  isOpen(incidentId: string): boolean;
  /** Une fois l'opération archivée, ses tracés ne se lisent plus. */
  isKept(incidentId: string): boolean;
  /** L'unité est engagée sur l'opération. */
  hasUnit(incidentId: string, unitId: string): boolean;
  unitName(unitId: string): string | undefined;
  /** Le nom d'un moyen militaire que les autorités civiles de cette opération ne voient pas. */
  hiddenNameIn(incidentId: string, text: string): string | undefined;
  note(incidentId: string, line: string): void;
}
export const TRACING_INCIDENTS = Symbol("TRACING_INCIDENTS");

export interface TracingDirectory {
  nameOf(username: string): string;
}
export const TRACING_DIRECTORY = Symbol("TRACING_DIRECTORY");

/** Prévient ceux que le tracé concerne. */
export interface TracingEvents {
  moved(tracing: Tracing, step: TracingStepKind, by: { username: string; name: string }, note?: string): void;
  /** Un tracé a changé : les cartes relisent, personne n'est alerté. */
  changed(): void;
}
export const TRACING_EVENTS = Symbol("TRACING_EVENTS");

export interface TracingClock {
  now(): Date;
}
export const TRACING_CLOCK = Symbol("TRACING_CLOCK");
