// ============================================================================
// IRIS — cas d'usage de l'analytique : lire les registres, calculer la vue
//
// Rien n'est gardé : chaque lecture recalcule sur l'état présent des
// registres. Les chiffres sont des agrégats de la station, sans détail
// d'incident ni de victime.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { computeAnalytics, type AnalyticsView } from "@/modules/analytics/domain/analytics";
import {
  ANALYTICS_CLOCK,
  ANALYTICS_SOURCES,
  type AnalyticsClock,
  type AnalyticsSources,
} from "@/modules/analytics/ports/analytics.ports";

export type { AnalyticsView } from "@/modules/analytics/domain/analytics";

@Injectable()
export class AnalyticsService {
  constructor(
    @Inject(ANALYTICS_SOURCES) private readonly sources: AnalyticsSources,
    @Inject(ANALYTICS_CLOCK) private readonly clock: AnalyticsClock,
  ) {}

  async view(): Promise<AnalyticsView> {
    const orders = await this.sources.orders();
    return computeAnalytics(this.sources.domain(), orders, this.sources.triage(), this.clock.now());
  }
}
