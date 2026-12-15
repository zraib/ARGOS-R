// ============================================================================
// IRIS — ports du registre des plans : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { PlansState } from "@/modules/plans/domain/plans";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface PlansStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): PlansState;
  save(state: PlansState): void;
}
export const PLANS_STORE = Symbol("PLANS_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface PlansDirectory {
  nameOf(username: string): string;
}
export const PLANS_DIRECTORY = Symbol("PLANS_DIRECTORY");

/** Prévient les postes ouverts que le registre a changé. */
export interface PlansEvents {
  changed(): void;
}
export const PLANS_EVENTS = Symbol("PLANS_EVENTS");

/**
 * La main courante de crise (tableau ORSEC) : le déclenchement et la levée
 * d'un plan y sont inscrits sous le nom de qui l'a fait.
 */
export interface PlansJournal {
  note(active: boolean, label: string, username: string): void;
}
export const PLANS_JOURNAL = Symbol("PLANS_JOURNAL");

/** L'heure du serveur. */
export interface PlansClock {
  now(): Date;
}
export const PLANS_CLOCK = Symbol("PLANS_CLOCK");
