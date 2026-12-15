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
