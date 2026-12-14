// ============================================================================
// IRIS — ports du tableau ORSEC : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { OrsecState } from "@/modules/orsec/domain/orsec";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface OrsecStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): OrsecState;
  save(state: OrsecState): void;
}
export const ORSEC_STORE = Symbol("ORSEC_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface OrsecDirectory {
  nameOf(username: string): string;
}
export const ORSEC_DIRECTORY = Symbol("ORSEC_DIRECTORY");

/** Prévient les postes ouverts que le tableau a changé. */
export interface OrsecEvents {
  changed(): void;
}
export const ORSEC_EVENTS = Symbol("ORSEC_EVENTS");

/** L'heure du serveur. */
export interface OrsecClock {
  now(): Date;
}
export const ORSEC_CLOCK = Symbol("ORSEC_CLOCK");
