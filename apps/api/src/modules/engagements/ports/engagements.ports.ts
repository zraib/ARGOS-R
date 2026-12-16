// ============================================================================
// IRIS — ports du registre des engagements : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { CardEngagementFacts, CardEvent, HolderFacts, PersonCard, VehicleCard } from "@/modules/engagements/domain/cards";
import type { EngagementHolderKind, EngagementsState } from "@/modules/engagements/domain/engagements";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface EngagementsStore {
  load(): EngagementsState;
  save(state: EngagementsState): void;
}
export const ENGAGEMENTS_STORE = Symbol("ENGAGEMENTS_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface EngagementsDirectory {
  nameOf(username: string): string;
}
export const ENGAGEMENTS_DIRECTORY = Symbol("ENGAGEMENTS_DIRECTORY");

/** Une personne ou un véhicule, tel que le registre des fiches le désigne. */
export interface CardRef {
  kind: "person" | "vehicle";
  id: string;
}

/** Ce qu'une fiche dit d'elle pour être inscrite à un engagement. */
export interface CardDescription {
  label: string;
  detail: string;
  holderKind: EngagementHolderKind;
  holderId: string;
  holderName: string;
}

/**
 * Les fiches nommées (liste nominative et parcs de véhicules, ADR 0026 et
 * 0032) : on les engage, on les libère, on les décrit.
 */
export interface EngagementCards {
  /** La raison pour laquelle la fiche ne peut pas partir, ou `null`. */
  refusal(ref: CardRef): { reason: string; missing: boolean } | null;
  describe(ref: CardRef): CardDescription | undefined;
  /** Engage toutes les fiches, ou aucune. */
  engage(requests: readonly (CardRef & { engagement: CardEngagementFacts })[], username: string): void;
  /** Rend la fiche à la disponibilité ou à l'état de retour. */
  release(ref: CardRef, engagementId: string, back: string, username: string): void;
  /** Inscrit sur la fiche un engagement de démonstration, sans toucher à sa disponibilité. */
  attach(ref: CardRef, engagement: CardEngagementFacts): void;
  /** Toutes les personnes de la station ; `only` : celles d'une entité. */
  people(only?: { kind: EngagementHolderKind; id: string }): PersonCard[];
  /** Une personne et son historique. */
  person(id: string): (PersonCard & { history: CardEvent[] }) | undefined;
  /** Tous les véhicules de la station. */
  vehicles(): VehicleCard[];
  /** Un véhicule et son historique. */
  vehicle(id: string): (VehicleCard & { history: CardEvent[] }) | undefined;
  /** Toutes les entités de la station. */
  holders(): HolderFacts[];
}
export const ENGAGEMENT_CARDS = Symbol("ENGAGEMENT_CARDS");

/** Un article de parc d'équipement. */
export interface StockItem {
  id: string;
  desig: string;
  cat: string;
  cond: string;
  unitId: string;
  unitName: string;
  stock: number;
  threshold: number;
}

/** Le matériel des parcs : il sort pour un incident et y rentre, par le journal des mouvements. */
export interface EngagementStock {
  find(itemId: string): StockItem | undefined;
  list(): StockItem[];
  /** Sortie vers l'incident (mouvement « sortie » au journal). */
  out(itemId: string, qty: number, incidentId: string, note: string, username: string): void;
  /** Retour au parc (mouvement « entrée » au journal). */
  back(itemId: string, qty: number, from: string, note: string, username: string): void;
}
export const ENGAGEMENT_STOCK = Symbol("ENGAGEMENT_STOCK");

/** Ce que le registre sait d'un incident. */
export interface IncidentFacts {
  id: string;
  label: string;
  open: boolean;
  type: string;
  sev: string;
  region: string;
}

export interface EngagementIncidents {
  find(incidentId: string): IncidentFacts | undefined;
  /** Les incidents ouverts de la station. */
  open(): IncidentFacts[];
}
export const ENGAGEMENT_INCIDENTS = Symbol("ENGAGEMENT_INCIDENTS");

/** Prévient les postes ouverts que le registre a changé. */
export interface EngagementsEvents {
  changed(): void;
}
export const ENGAGEMENTS_EVENTS = Symbol("ENGAGEMENTS_EVENTS");

/** L'heure du serveur. */
export interface EngagementsClock {
  now(): Date;
}
export const ENGAGEMENTS_CLOCK = Symbol("ENGAGEMENTS_CLOCK");
