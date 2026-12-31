// ============================================================================
// IRIS — ports de l'analytique : les registres qu'elle lit, et l'heure
// ============================================================================

import type { DomainFacts, OrderFact, TriageFact } from "@/modules/analytics/domain/analytics";

/** Le lecteur voit-il ce moyen ? Un civil ne compte que les siens (ADR 0041). */
export type SeesMeans = (kind: "unit" | "hospital", id: string) => boolean;

/** Les registres de la station, lus au moment du calcul, réduits aux moyens que le lecteur voit. */
export interface AnalyticsSources {
  /** Incidents, unités, hôpitaux et équipements. */
  domain(sees: SeesMeans): DomainFacts;
  /** Toutes les missions d'engagement d'une unité, quel que soit leur état. */
  orders(sees: SeesMeans): Promise<OrderFact[]>;
  /** Toutes les fiches de triage. */
  triage(): TriageFact[];
}
export const ANALYTICS_SOURCES = Symbol("ANALYTICS_SOURCES");

/** L'heure du serveur. */
export interface AnalyticsClock {
  now(): Date;
}
export const ANALYTICS_CLOCK = Symbol("ANALYTICS_CLOCK");
