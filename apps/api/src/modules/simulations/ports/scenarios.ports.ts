// ============================================================================
// IRIS — ports du registre des scénarios : ce dont le cas d'usage a besoin du
// dehors (ADR 0100)
// ============================================================================

import type { ScenariosState } from "@/modules/simulations/domain/scenarios";
import type { MeansFact } from "@/modules/simulations/domain/trial";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface ScenariosStore {
  load(): ScenariosState;
  save(state: ScenariosState): void;
}
export const SCENARIOS_STORE = Symbol("SCENARIOS_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface ScenariosDirectory {
  nameOf(username: string): string;
}
export const SCENARIOS_DIRECTORY = Symbol("SCENARIOS_DIRECTORY");

/** Prévient les postes ouverts que le registre a changé. */
export interface ScenariosEvents {
  changed(): void;
}
export const SCENARIOS_EVENTS = Symbol("SCENARIOS_EVENTS");

/** Les moyens de la station, pour l'épreuve ; et le territoire, pour situer un point. */
export interface ScenariosRegisters {
  /** Tous les moyens comptables, sans filtre de droits (le lecteur s'en charge). */
  means(): MeansFact[];
  /** La province dont le chef-lieu est le plus proche, et sa région. */
  placeAt(ll: readonly [number, number]): { province: string; region: string } | null;
  /** La région d'une province nommée. */
  regionOf(province: string): string | undefined;
}
export const SCENARIOS_REGISTERS = Symbol("SCENARIOS_REGISTERS");

/** L'heure du serveur. */
export interface ScenariosClock {
  now(): Date;
}
export const SCENARIOS_CLOCK = Symbol("SCENARIOS_CLOCK");
