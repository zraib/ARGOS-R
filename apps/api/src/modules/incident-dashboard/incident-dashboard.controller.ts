import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { DomainService } from "@/modules/domain/domain.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { CareChainService } from "@/modules/incident-dashboard/care-chain.service";
import { IncidentDashboardService } from "@/modules/incident-dashboard/incident-dashboard.service";
import type { AuthUser } from "@/common/types/auth-user";

@ApiTags("incident-dashboard")
@ApiBearerAuth()
@Controller()
export class IncidentDashboardController {
  constructor(
    private readonly dashboard: IncidentDashboardService,
    private readonly chain: CareChainService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  @Get("incidents/:id/dashboard")
  @ApiReturns("IncidentDashboard")
  @RequirePermission("dash_incident:view")
  @ApiOperation({
    summary: "Tableau de bord d'UNE opération.",
    description:
      "Double garde : la permission `dash_incident:view` (le rôle peut-il lire un tableau de bord " +
      "d'incident ?) ET la portée de visibilité (celui-CI est-il le sien ?). La première seule " +
      "laisserait un compte du PC tactique ouvrir le tableau de bord d'une autre opération en devinant son identifiant.",
  })
  @ApiResponse({ status: 404, description: "Incident inconnu — ou hors de la portée du compte." })
  async incidentDashboard(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    this.assertVisible(id, user);
    return this.dashboard.build(id, user);
  }

  @Get("incidents/:id/care-chain")
  @ApiReturns("CareChainView")
  @RequirePermission("dash_incident:view")
  @ApiOperation({
    summary: "Chaîne de prise en charge d'UNE opération, éclatée en ses pièces.",
    description:
      "Unités, points de tri, établissements, morgues et abris de l'opération, les victimes parties de l'un vers " +
      "l'autre, et ce qui manque. Des nombres : ni étiquette ni nom de victime. Même double garde que le tableau de bord.",
  })
  @ApiResponse({ status: 404, description: "Incident inconnu — ou hors de la portée du compte." })
  careChain(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    this.assertVisible(id, user);
    return this.chain.build(id, user);
  }

  /**
   * 404 dans les DEUX cas, et volontairement : distinguer « inconnu » de
   * « interdit » apprendrait à un compte hors portée qu'une opération existe.
   */
  private assertVisible(id: string, user: AuthUser): void {
    const inc = this.domain.listIncidents().find((i) => i.id === id);
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, x) => this.domain.regionOfEntity(kind, x));
    if (!inc || !this.visibility.canSeeIncident(inc, scope, (x) => this.domain.entitiesOnIncident(x))) {
      throw new NotFoundException(`Incident inconnu : ${id}`);
    }
  }
}
