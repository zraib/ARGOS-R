// ============================================================================
// IRIS — ports du triage de masse : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { TriageState } from "@/modules/triage/domain/triage";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface TriageStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): TriageState;
  save(state: TriageState): void;
}
export const TRIAGE_STORE = Symbol("TRIAGE_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface TriageDirectory {
  nameOf(username: string): string;
}
export const TRIAGE_DIRECTORY = Symbol("TRIAGE_DIRECTORY");

/** Prévient les postes ouverts que le triage a changé. */
export interface TriageEvents {
  changed(): void;
}
export const TRIAGE_EVENTS = Symbol("TRIAGE_EVENTS");

/** L'heure du serveur. */
export interface TriageClock {
  now(): Date;
}
export const TRIAGE_CLOCK = Symbol("TRIAGE_CLOCK");
