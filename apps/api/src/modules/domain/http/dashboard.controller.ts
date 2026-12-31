// ============================================================================
// ARGOS — adaptateur HTTP du domaine · catalogue, statistiques de commandement, fil, répartition, référentiel géographique
//
// Issu de la découpe de l'ancien `domain.controller.ts` (60 routes, 12 services
// injectés, un seul fichier). Chaque contrôleur n'injecte que ce qu'il emploie ;
// les permissions et portées de chaque route sont INCHANGÉES — la suite de tests
// et `authz-coverage.spec.ts` en font foi.
// ============================================================================

import { Get, Controller } from "@nestjs/common";
import { SelfService } from "@/common/decorators/self-service.decorator";
import { ApiOperation, ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RiskService } from "@/modules/domain/risk.service";
import { DomainService } from "@/modules/domain/domain.service";
import { CatalogService } from "@/modules/domain/catalog.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { feedReach } from "@/modules/domain/feed-reach";
import { incidentReach } from "@/modules/domain/incident-reach";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import type { AuthUser } from "@/common/types/auth-user";

@ApiTags("domain")
@ApiBearerAuth()
@Controller()
export class DashboardController {
  constructor(
    private readonly risk: RiskService,
    private readonly domain: DomainService,
    private readonly catalog: CatalogService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  // Ouvert à tout compte connecté : c'est le contenu qui suit le rôle, section
  // par section (`CatalogService.forReader`). Un seul verrou sur la route
  // vidait les écrans de neuf modules pour les rôles qui y ont pourtant droit.
  @Get("catalog")
  @ApiReturns("Catalog")
  @SelfService()
  @ApiOperation({ summary: "Catalogue des modules opérationnels (inventaire, triage, ORSEC, …) — chaque section selon les droits du compte ; une section fermée est rendue vide" })
  catalogAll(@CurrentUser() user: AuthUser) {
    return this.catalog.forReader((p) => user.permissions === "*" || user.permissions.includes(p), incidentReach(user, this.domain, this.visibility), this.means.readerOf(user).sees);
  }

  @Get("dashboard/stats")
  @RequirePermission("dashboard:view")
  @ApiReturns("DashStats")
  @ApiOperation({ summary: "Statistiques de commandement : évolution 30 j, gravité, bilan humain, saturation hospitalière, posture des unités" })
  dashboardStats() {
    return this.domain.stats();
  }

  @Get("dashboard/risk")
  @RequirePermission("dashboard:view")
  @ApiReturns("RiskEnvelope")
  @ApiOperation({
    summary: "Prédictions de risques (moteur déterministe, calculé côté serveur)",
    description:
      "Le moteur tourne UNE fois sur les données faisant foi de l'API (mémo 5 s) au lieu de N fois " +
      "dans N navigateurs. L'enveloppe expose computeMs et cached pour rendre le coût observable.",
  })
  dashboardRisk() {
    return this.risk.predictions();
  }

  @Get("feed")
  @ApiReturns("FeedItem", { array: true })
  @RequirePermission("incidents:view")
  @ApiOperation({
    summary: "Fil des événements, du plus récent au plus ancien.",
    description:
      "Chaque compte lit ce qui touche les incidents qu'il voit, les moyens qui les servent et les décisions nationales " +
      "(ADR 0076). Un compte civil ne lit pas les lignes sur un moyen militaire que le PC FAR ne lui a pas montré.",
  })
  feed(@CurrentUser() user: AuthUser) {
    return this.domain.listFeed(feedReach(user, this.domain, this.visibility, this.means));
  }

  @Get("reference")
  @SelfService()
  @ApiReturns("Reference")
  @ApiOperation({ summary: "Données de référence : provinces, routes d'animation carte" })
  reference() {
    return this.domain.reference();
  }
}
