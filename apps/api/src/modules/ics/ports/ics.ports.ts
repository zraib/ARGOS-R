// ============================================================================
// IRIS — ports des formulaires ICS : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { IcsForm, IcsState } from "@/modules/ics/domain/ics";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface IcsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): IcsState;
  save(state: IcsState): void;
}
export const ICS_STORE = Symbol("ICS_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface IcsDirectory {
  nameOf(username: string): string;
}
export const ICS_DIRECTORY = Symbol("ICS_DIRECTORY");

/** Les incidents de la station : un formulaire n'en documente qu'un qui existe. */
export interface IcsIncidents {
  exists(incidentId: string): boolean;
}
export const ICS_INCIDENTS = Symbol("ICS_INCIDENTS");

/** Prévient les postes ouverts que les formulaires ont changé. */
export interface IcsEvents {
  changed(): void;
  /** Un formulaire vient d'être soumis, approuvé ou renvoyé : son dernier geste le dit. `submitter` : qui l'avait soumis. */
  moved(form: IcsForm, submitter?: string): void;
}
export const ICS_EVENTS = Symbol("ICS_EVENTS");

/** L'heure du serveur. */
export interface IcsClock {
  now(): Date;
}
export const ICS_CLOCK = Symbol("ICS_CLOCK");
