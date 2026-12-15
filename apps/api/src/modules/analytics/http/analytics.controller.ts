// ============================================================================
// IRIS — adaptateur HTTP de l'analytique
//
// Lire : `analytics:view`. La vue ne porte que des agrégats de la station
// (moyennes, comptes, taux), jamais le détail d'un incident ou d'une victime.
// ============================================================================

import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { AnalyticsService, type AnalyticsView } from "@/modules/analytics/application/analytics.service";

@ApiTags("analytics")
@ApiBearerAuth()
@Controller("analytics")
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  @ApiOperation({ summary: "Indicateurs de la station : délais d'intervention et d'évacuation sur 30 jours, tendance, utilisation, saturation, issues du triage" })
  @RequirePermission("analytics:view")
  @ApiReturns("AnalyticsView")
  view(): Promise<AnalyticsView> {
    return this.analytics.view();
  }
}
