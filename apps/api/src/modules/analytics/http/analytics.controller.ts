// ============================================================================
// IRIS — adaptateur HTTP de l'analytique
//
// Lire : `analytics:view`. Les comptes portent sur toute la station et ne nomment
// rien ; une opération n'est nommée, avec son bilan, qu'à un compte qui la voit.
// Un compte civil ne mesure que ses moyens : les unités militaires n'y sont pas.
// ============================================================================

import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { AnalyticsService, type AnalyticsView } from "@/modules/analytics/application/analytics.service";

@ApiTags("analytics")
@ApiBearerAuth()
@Controller("analytics")
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly means: MeansViewService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Retour d'expérience sur treize mois : ce qui revient par région et par nature, les mois et les heures, le délai de chaque étape, la durée des opérations, et chaque opération que le compte voit, avec ce qu'on en a retenu",
  })
  @RequirePermission("analytics:view")
  @ApiReturns("AnalyticsView")
  review(@CurrentUser() user: AuthUser): Promise<AnalyticsView> {
    return this.analytics.review({ means: this.means.readerOf(user).sees, incident: incidentReach(user, this.domain, this.visibility) });
  }
}
