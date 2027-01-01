// ============================================================================
// IRIS — cas d'usage de l'analytique : lire les registres, calculer la vue
//
// Rien n'est gardé : chaque lecture recalcule sur l'état présent des registres.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { computeIndicators, type StationIndicators } from "@/modules/analytics/domain/indicators";
import { buildReview, type AnalyticsView } from "@/modules/analytics/domain/review";
import { ANALYTICS_CLOCK, ANALYTICS_SOURCES, type AnalyticsClock, type AnalyticsSources, type SeesMeans } from "@/modules/analytics/ports/analytics.ports";

export type { StationIndicators } from "@/modules/analytics/domain/indicators";
export type { AnalyticsView } from "@/modules/analytics/domain/review";

/** Ce que le lecteur voit : les moyens qu'il peut compter, les opérations qu'il peut nommer. */
export interface AnalyticsReader {
  means: SeesMeans;
  incident: (id: string) => boolean;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @Inject(ANALYTICS_SOURCES) private readonly sources: AnalyticsSources,
    @Inject(ANALYTICS_CLOCK) private readonly clock: AnalyticsClock,
  ) {}

  /** Le retour d'expérience des treize derniers mois. */
  async review(reader: AnalyticsReader): Promise<AnalyticsView> {
    const orders = await this.sources.orders(reader.means);
    return buildReview({ operations: this.sources.operations(), orders, triage: this.sources.triage() }, reader.incident, this.clock.now());
  }

  /** Les indicateurs du moment, pour le Copilot. */
  async indicators(means: SeesMeans): Promise<StationIndicators> {
    const orders = await this.sources.orders(means);
    return computeIndicators(this.sources.domain(means), orders, this.sources.triage(), this.clock.now());
  }
}
