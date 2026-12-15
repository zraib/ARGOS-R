// ============================================================================
// IRIS — ports de la liste nominative et du parc de véhicules : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { RosterState } from "@/modules/roster/domain/roster";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface RosterStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): RosterState;
  save(state: RosterState): void;
}
export const ROSTER_STORE = Symbol("ROSTER_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface RosterDirectory {
  nameOf(username: string): string;
}
export const ROSTER_DIRECTORY = Symbol("ROSTER_DIRECTORY");

/** Une unité de la station : son nom et l'effectif qu'elle déclare. */
export interface RosterUnit {
  id: string;
  name: string;
  declared: number;
}

/** Les unités, tenues par le domaine. */
export interface RosterUnits {
  find(unitId: string): RosterUnit | undefined;
  /** Toutes les unités (destinations d'une mutation ou d'une réaffectation). */
  list(): RosterUnit[];
}
export const ROSTER_UNITS = Symbol("ROSTER_UNITS");

/** Prévient les postes ouverts qu'une liste ou un parc a changé. */
export interface RosterEvents {
  changed(unitIds: string[]): void;
}
export const ROSTER_EVENTS = Symbol("ROSTER_EVENTS");

/** L'heure du serveur. */
export interface RosterClock {
  now(): Date;
}
export const ROSTER_CLOCK = Symbol("ROSTER_CLOCK");
