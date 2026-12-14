// ============================================================================
// IRIS — adaptateur HTTP des prévisions (risques, conscience situationnelle)
//
// Lecture immédiate : le résultat du modèle s'il est à jour, sinon celui du
// moteur de règles avec `pending: true` le temps que le modèle calcule. Les
// postes sont prévenus par le flux temps réel (`forecasts`) quand il a fini.
// ============================================================================

import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ForecastsService, type ForecastRefresh, type RiskForecast, type SituationForecast } from "@/modules/assistant/application/forecasts.service";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SkipAudit } from "@/common/decorators/skip-audit.decorator";

@ApiTags("assistant")
@ApiBearerAuth()
@Controller("forecasts")
export class ForecastsController {
  constructor(private readonly forecasts: ForecastsService) {}

  @Get("risk")
  @RequirePermission("dashboard:view")
  @ApiReturns("RiskForecast")
  @ApiOperation({
    summary: "Prédictions de risques : modèle de langage si son résultat est à jour, sinon moteur de règles",
    description: "Calculées une fois pour tous les postes, par état des données. `pending` : le modèle calcule, relire après l'événement temps réel `forecasts`.",
  })
  risk(): RiskForecast {
    return this.forecasts.riskForecast();
  }

  @Get("situation")
  @RequirePermission("dashboard:view")
  @ApiReturns("SituationForecast")
  @ApiOperation({ summary: "Conscience situationnelle : synthèse, menaces, tensions sur les moyens, recommandations" })
  situation(): SituationForecast {
    return this.forecasts.situationForecast();
  }

  // Une demande de recalcul, pas un acte sur les données : hors du journal d'audit.
  @Post("refresh")
  @HttpCode(202)
  @SkipAudit()
  @RequirePermission("dashboard:view")
  @ApiReturns("ForecastRefresh", { status: 202 })
  @ApiOperation({ summary: "Demande au modèle de recalculer les prévisions, même si les données n'ont pas changé" })
  refresh(): ForecastRefresh {
    return this.forecasts.refresh();
  }
}

