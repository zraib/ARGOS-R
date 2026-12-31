// ============================================================================
// IRIS — ports des familles et des proches : ce dont les cas d'usage ont besoin du dehors
// ============================================================================

import type { HouseholdsState } from "@/modules/families/domain/households";
import type { News, RequestsState, Trace } from "@/modules/families/domain/relatives";

export interface HouseholdsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): HouseholdsState;
  save(state: HouseholdsState): void;
}
export const HOUSEHOLDS_STORE = Symbol("HOUSEHOLDS_STORE");

export interface RequestsStore {
  load(): RequestsState;
  save(state: RequestsState): void;
}
export const REQUESTS_STORE = Symbol("REQUESTS_STORE");

/** L'abri tel que sa fiche le tient : c'est elle qui porte le nombre d'hébergés. */
export interface ShelterSite {
  id: string;
  nom: string;
  capacity: number;
  occupants: number;
}

export interface FamilyShelters {
  find(id: string): ShelterSite | undefined;
  setOccupants(id: string, occupants: number): void;
}
export const FAMILY_SHELTERS = Symbol("FAMILY_SHELTERS");

/** Les registres où une personne peut laisser une trace, hors des familles des abris. */
export interface TraceRegisters {
  traces(): Trace[];
}
export const TRACE_REGISTERS = Symbol("TRACE_REGISTERS");

/** Nom affiché d'un compte (grade et nom). */
export interface FamiliesDirectory {
  nameOf(username: string): string;
}
export const FAMILIES_DIRECTORY = Symbol("FAMILIES_DIRECTORY");

export interface FamiliesEvents {
  /** Le registre d'un abri ou une demande a changé : les écrans qui les montrent relisent. */
  changed(): void;
  /** Une trace ressemble à une personne cherchée, ou l'on sait ce qu'est devenue celle qu'on a reconnue : l'équipe est alertée. */
  news(news: News): void;
}
export const FAMILIES_EVENTS = Symbol("FAMILIES_EVENTS");

export interface FamiliesClock {
  now(): Date;
  /** Joue `fn` à cette cadence ; rend de quoi l'arrêter. */
  every(ms: number, fn: () => void): () => void;
}
export const FAMILIES_CLOCK = Symbol("FAMILIES_CLOCK");
