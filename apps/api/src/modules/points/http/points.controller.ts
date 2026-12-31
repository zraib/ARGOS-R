// ============================================================================
// IRIS — adaptateur HTTP des points d'opération
//
// Lire : `reports:view`, pour les opérations que le compte voit. Une autorité
// civile lit les points de situation, jamais la synthèse qu'un PC FAR destine
// au COIA. Écrire : le PC qui conduit l'opération, soit le chef du PC FAR et sa
// Cellule opérations, soit, tant qu'aucun PC FAR n'est là, le Secrétariat et la
// Cellule opérations du PC opérationnel (ADR 0064).
// ============================================================================

import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { farActive } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { PointsService, type PointsBoardView, type PointsReader } from "@/modules/points/application/points.service";
import { PointValidationError, readByCivils, type PointDesk } from "@/modules/points/domain/points";
import { PublishPointDto } from "@/modules/points/http/dto";
import type { Role } from "@/shared/permissions";

/** Qui écrit pour le PC qui conduit ; l'administration peut le faire pour l'un et l'autre. */
const WRITERS: Record<PointDesk, readonly Role[]> = {
  far: ["far_chef", "far_operations", "admin", "superadmin"],
  pco: ["pco_secretariat", "pco_operations", "admin", "superadmin"],
};

@ApiTags("points")
@ApiBearerAuth()
@Controller("points")
export class PointsController {
  constructor(
    private readonly points: PointsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("PointsBoardView")
  @RequirePermission("reports:view")
  @ApiOperation({ summary: "Synthèses et points de situation des opérations que ce compte voit, du plus récent au plus ancien" })
  board(@CurrentUser() user: AuthUser): PointsBoardView {
    return this.means.readerOf(user).mask(this.points.view(this.readerOf(user)));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("PointView", { status: 201 })
  @RequirePermission("reports:create")
  @ApiOperation({
    summary: "Publier une synthèse au COIA ou un point de situation aux autorités civiles",
    description: "Écrit par le PC FAR pour l'opération qu'il conduit ou, tant qu'il n'y en a pas, par le PC opérationnel de la région. Numéroté et figé avec les chiffres de l'heure ; ceux à qui il s'adresse sont alertés.",
  })
  @ApiResponse({ status: 400, description: "Opération close, heure passée, ou point civil qui nomme un moyen militaire non partagé." })
  @ApiResponse({ status: 403, description: "Ce compte ne conduit pas cette opération." })
  publish(@Body() dto: PublishPointDto, @CurrentUser() user: AuthUser) {
    if (!this.readerOf(user).writesFor.includes(dto.incidentId)) {
      throw new ForbiddenException("Le chef du PC FAR et sa Cellule opérations écrivent les points de l'opération qu'ils conduisent ; sans PC FAR, le Secrétariat et la Cellule opérations du PC opérationnel.");
    }
    try {
      return this.points.publish(dto, user);
    } catch (e) {
      if (e instanceof PointValidationError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): PointsReader {
    const reach = incidentReach(user, this.domain, this.visibility);
    const civil = this.means.isCivil(user);
    return {
      sees: (p) => reach(p.incidentId) && (!civil || readByCivils(p)),
      writesFor: this.domain
        .listIncidents()
        .filter((i) => i.st !== "closed" && !i.archived && WRITERS[farActive(i) ? "far" : "pco"].includes(user.role) && reach(i.id))
        .map((i) => i.id),
    };
  }
}
