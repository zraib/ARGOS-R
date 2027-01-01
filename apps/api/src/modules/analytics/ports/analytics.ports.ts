// ============================================================================
// IRIS — ports de l'analytique : les registres qu'elle lit, et l'heure
// ============================================================================

import type { OrderFact, TriageFact } from "@/modules/analytics/domain/delays";
import type { DomainFacts } from "@/modules/analytics/domain/indicators";
import type { OperationFact } from "@/modules/analytics/domain/review";

/** Le lecteur voit-il ce moyen ? Un civil ne compte que les siens (ADR 0041). */
export type SeesMeans = (kind: "unit" | "hospital", id: string) => boolean;

/** Les registres de la station, lus au moment du calcul, réduits aux moyens que le lecteur voit. */
export interface AnalyticsSources {
  /** Incidents, unités, hôpitaux et équipements du moment. */
  domain(sees: SeesMeans): DomainFacts;
  /** Toutes les opérations que la station garde, closes et archivées comprises. */
  operations(): OperationFact[];
  /** Tous les ordres donnés aux unités, quel que soit leur état. */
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
