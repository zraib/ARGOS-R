// ============================================================================
// IRIS — ports de la liste nominative et du parc de véhicules : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { HolderKind, RosterState } from "@/modules/roster/domain/roster";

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

/** Une entité de la station : sa nature, son nom et l'effectif qu'elle déclare. */
export interface RosterHolder {
  kind: HolderKind;
  id: string;
  name: string;
  /** Effectif déclaré par la fiche de l'entité (un nombre). */
  declared: number;
  /** Ville, pour situer l'entité dans une recherche. */
  city: string;
}

/** Les entités, tenues par le domaine. */
export interface RosterHolders {
  find(kind: HolderKind, id: string): RosterHolder | undefined;
  /** Les entités d'une nature (destinations d'une mutation), ou toutes. */
  list(kind?: HolderKind): RosterHolder[];
}
export const ROSTER_HOLDERS = Symbol("ROSTER_HOLDERS");

/** Prévient les postes ouverts qu'une liste ou un parc a changé. */
export interface RosterEvents {
  changed(holderIds: string[]): void;
}
export const ROSTER_EVENTS = Symbol("ROSTER_EVENTS");

/** L'heure du serveur. */
export interface RosterClock {
  now(): Date;
}
export const ROSTER_CLOCK = Symbol("ROSTER_CLOCK");
