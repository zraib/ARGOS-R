// ============================================================================
// IRIS — ports des relevés de capacité : les registres lus, le stockage,
// l'heure et la cadence
// ============================================================================

import type { ReadingSeries, ReadingsState } from "@/modules/capacity-history/domain/readings";

/** Les registres de Capacité, comptés au moment de l'appel. */
export interface CapacitySources {
  /** Toute la station, ou la seule part des moyens civils. */
  current(part?: "civil"): ReadingSeries;
}
export const CAPACITY_SOURCES = Symbol("CAPACITY_SOURCES");

/** Où la station garde ses relevés. */
export interface ReadingsStore {
  load(): ReadingsState;
  save(state: ReadingsState): void;
}
export const READINGS_STORE = Symbol("READINGS_STORE");

/** L'heure du serveur, et un rappel régulier. */
export interface ReadingsClock {
  now(): Date;
  /** Appelle `fn` toutes les `ms` ; rend de quoi arrêter. */
  every(ms: number, fn: () => void): () => void;
}
export const READINGS_CLOCK = Symbol("READINGS_CLOCK");
