// ============================================================================
// IRIS — ports de la file du répartiteur : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { CommandPosts, NeedLevel } from "@/modules/dispatch/domain/levels";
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

/** Ce que la file sait d'un incident : sa nature (pour les capacités attendues), son point, et les PC qui le conduisent. */
export interface NeedIncident {
  type: string;
  point: [number, number];
  posts: CommandPosts;
  /** Ni clos ni archivé : une demande sans réponse n'alerte personne au-delà. */
  open: boolean;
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
  /** Les incidents que voit l'émetteur : il ne reprend pas une unité qui sert hors de sa portée. */
  reaches: (incidentId: string) => boolean;
}

/**
 * Les ordres : engager une unité pour un besoin émet un ordre (mission
 * « order ») vers elle, par la même boucle que l'écran de répartition.
 */
export interface DispatchOrders {
  /**
   * Émet l'ordre ; rend son identifiant. Une unité qui sert ailleurs change
   * d'incident si l'émetteur tranche sur l'ordre qui la tient ; sinon, lève.
   */
  issue(request: OrderRequest): Promise<string>;
}
export const DISPATCH_ORDERS = Symbol("DISPATCH_ORDERS");

/** Un convoi, tel que la file le suit. */
export interface ConvoyState {
  id: string;
  label: string;
  /** Parti, il est attendu à `etaAt` ; pas encore parti, on sait seulement qu'il se prépare. */
  departed: boolean;
  etaAt: string | null;
}

/** Les convois qui répondent à une demande (ADR 0094). L'envoi passe par le lecteur, qui porte les droits du compte. */
export interface DispatchConvoys {
  find(convoyId: string): ConvoyState | undefined;
  /** Celui qui l'attendait le dit arrivé. */
  received(convoyId: string, by: string): void;
}
export const DISPATCH_CONVOYS = Symbol("DISPATCH_CONVOYS");

/** Prévient les postes ouverts que la file a changé. */
export interface DispatchEvents {
  changed(): void;
}
export const DISPATCH_EVENTS = Symbol("DISPATCH_EVENTS");

/**
 * Ce que devient une demande : une unité ou un convoi part, arrive, ou n'ira
 * pas ; elle est réglée autrement, refusée, ou transmise plus haut.
 */
export type NeedAnswer =
  | { outcome: "served"; unitName: string }
  | { outcome: "convoy" | "arrived" | "reopened"; by: string }
  | { outcome: "settled" | "refused"; note: string }
  | { outcome: "forwarded"; level: NeedLevel };

/** Prévient les comptes concernés : une demande n'attend pas qu'on ouvre la file. */
export interface DispatchNotices {
  /** Une demande arrive à un niveau : la cellule qui la traite et son chef, sauf celui qui l'envoie. */
  requested(need: DispatchNeed, sender: string): void;
  /** Quelqu'un a répondu : `matricules`, l'auteur de la demande et ceux qui l'ont transmise. */
  answered(need: DispatchNeed, answer: NeedAnswer, matricules: string[]): void;
  /** Personne n'a répondu à temps : le niveau `above`, ou l'autorité du sommet (`null`). */
  overdue(need: DispatchNeed, above: NeedLevel | null): void;
}
export const DISPATCH_NOTICES = Symbol("DISPATCH_NOTICES");

/** L'heure du serveur, et sa cadence. */
export interface DispatchClock {
  now(): Date;
  /** Lance `fn` à chaque `ms` ; rend de quoi l'arrêter. */
  every(ms: number, fn: () => void): () => void;
}
export const DISPATCH_CLOCK = Symbol("DISPATCH_CLOCK");
