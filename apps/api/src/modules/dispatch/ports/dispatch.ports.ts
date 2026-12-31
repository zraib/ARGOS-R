// ============================================================================
// IRIS — ports de la file du répartiteur : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { DispatchNeed, DispatchState, NeedSide } from "@/modules/dispatch/domain/needs";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface DispatchStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): DispatchState;
  save(state: DispatchState): void;
}
export const DISPATCH_STORE = Symbol("DISPATCH_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface DispatchDirectory {
  nameOf(username: string): string;
}
export const DISPATCH_DIRECTORY = Symbol("DISPATCH_DIRECTORY");

/** Ce que la file sait d'un incident : sa nature (pour les capacités attendues) et son point. */
export interface NeedIncident {
  type: string;
  point: [number, number];
}

/** Les incidents de la station : un besoin n'appartient qu'à un incident qui existe. */
export interface DispatchIncidents {
  find(incidentId: string): NeedIncident | undefined;
}
export const DISPATCH_INCIDENTS = Symbol("DISPATCH_INCIDENTS");

/** Les unités de la station : on n'engage qu'une unité qui existe. */
export interface DispatchUnits {
  /** Le nom de l'unité, ou `undefined` si elle n'existe pas. */
  nameOf(unitId: string): string | undefined;
  /** De quel côté est l'unité : chacun engage les siennes. */
  sideOf(unitId: string): NeedSide | undefined;
  /** Laisse voir une unité militaire aux civils de l'incident. */
  share(incidentId: string, unitId: string, by: string): void;
}
export const DISPATCH_UNITS = Symbol("DISPATCH_UNITS");

/** Qui émet l'ordre : le compte de la session, tel que la boucle des missions le nomme. */
export interface OrderIssuer {
  role: string;
  userId: string;
  /** Entité que le compte tient (unité, cellule…), s'il en tient une. */
  entity?: string;
}

/** Un ordre à émettre vers une unité. */
export interface OrderRequest {
  incidentId: string;
  unitId: string;
  label: string;
  note: string;
  etaMin?: number;
  from: OrderIssuer;
}

/**
 * Les ordres : engager une unité pour un besoin émet un ordre (mission
 * « order ») vers elle, par la même boucle que l'écran de répartition.
 */
export interface DispatchOrders {
  /** L'unité est-elle déjà sous un ordre ouvert (émis, accepté, en cours) ? */
  engaged(unitId: string): Promise<boolean>;
  /** Émet l'ordre ; rend son identifiant. Lève si la boucle le refuse. */
  issue(request: OrderRequest): Promise<string>;
}
export const DISPATCH_ORDERS = Symbol("DISPATCH_ORDERS");

/** Prévient les postes ouverts que la file a changé. */
export interface DispatchEvents {
  changed(): void;
}
export const DISPATCH_EVENTS = Symbol("DISPATCH_EVENTS");

/** La réponse à une demande : l'unité qui part, ou le motif du refus. */
export type NeedAnswer = { outcome: "served"; unitName: string } | { outcome: "refused"; note: string };

/** Prévient les comptes concernés : une demande n'attend pas qu'on ouvre la file. */
export interface DispatchNotices {
  /** Une demande est inscrite : ceux qui la servent, sauf son auteur. */
  requested(need: DispatchNeed): void;
  /** Quelqu'un d'autre a répondu : l'auteur de la demande. */
  answered(need: DispatchNeed, answer: NeedAnswer): void;
}
export const DISPATCH_NOTICES = Symbol("DISPATCH_NOTICES");

/** L'heure du serveur. */
export interface DispatchClock {
  now(): Date;
}
export const DISPATCH_CLOCK = Symbol("DISPATCH_CLOCK");
