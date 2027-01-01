// ============================================================================
// IRIS — ports du relevé des dommages : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { DamageState } from "@/modules/damage/domain/damage";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface DamageStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): DamageState;
  save(state: DamageState): void;
}
export const DAMAGE_STORE = Symbol("DAMAGE_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface DamageDirectory {
  nameOf(username: string): string;
}
export const DAMAGE_DIRECTORY = Symbol("DAMAGE_DIRECTORY");

/** Les opérations : une fiche s'ouvre sur une opération en cours. */
export interface DamageIncidents {
  isOpen(incidentId: string): boolean;
}
export const DAMAGE_INCIDENTS = Symbol("DAMAGE_INCIDENTS");

/** Les abris : combien de personnes d'un bâtiment y sont attendues ou inscrites, depuis ce constat. */
export interface DamageHousing {
  housedFrom(damageId: string, since: string): number;
}
export const DAMAGE_HOUSING = Symbol("DAMAGE_HOUSING");

/** Un travail qui remet un lieu en état : où il en est, et qui le fait. */
export interface DamageWork {
  id: string;
  damageId: string;
  status: "requested" | "approved" | "assigned" | "inprogress" | "done" | "verified";
  /** Son dernier pas. */
  at: string;
  /** L'échéance. */
  due: string;
  unitId?: string;
}

/** Les travaux : le plus récent de chaque fiche d'abord, sans ceux qu'on a annulés. */
export interface DamageWorks {
  running(): Promise<DamageWork[]>;
}
export const DAMAGE_WORKS = Symbol("DAMAGE_WORKS");

/** Prévient les postes ouverts que le relevé a changé. */
export interface DamageEvents {
  changed(): void;
}
export const DAMAGE_EVENTS = Symbol("DAMAGE_EVENTS");

/** L'heure du serveur. */
export interface DamageClock {
  now(): Date;
}
export const DAMAGE_CLOCK = Symbol("DAMAGE_CLOCK");
