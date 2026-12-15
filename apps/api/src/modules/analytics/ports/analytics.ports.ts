// ============================================================================
// IRIS — ports de l'analytique : les registres qu'elle lit, et l'heure
// ============================================================================

import type { DomainFacts, OrderFact, TriageFact } from "@/modules/analytics/domain/analytics";

/** Les registres de la station, lus au moment du calcul. */
export interface AnalyticsSources {
  /** Incidents, unités, hôpitaux et équipements. */
  domain(): DomainFacts;
  /** Toutes les missions d'engagement d'une unité, quel que soit leur état. */
  orders(): Promise<OrderFact[]>;
  /** Toutes les fiches de triage. */
  triage(): TriageFact[];
}
export const ANALYTICS_SOURCES = Symbol("ANALYTICS_SOURCES");

/** L'heure du serveur. */
export interface AnalyticsClock {
  now(): Date;
}
export const ANALYTICS_CLOCK = Symbol("ANALYTICS_CLOCK");
