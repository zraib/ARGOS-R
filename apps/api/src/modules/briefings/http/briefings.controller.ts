// ============================================================================
// IRIS — adaptateur HTTP du briefing (ADR 0091)
//
// Le briefing suit les droits de la main courante : qui la lit le lit, qui la
// tient le signe. Une opération hors de portée n'existe pas.
// ============================================================================

import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { BriefingForbiddenError, BriefingsService, type BriefingsBoardView, type BriefingsIndexView, type BriefingsReader } from "@/modules/briefings/application/briefings.service";
import { BriefingNotFoundError, BriefingValidationError } from "@/modules/briefings/domain/briefings";
import { BriefingPartsDto, WithdrawBriefingDto } from "@/modules/briefings/http/dto";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";

@ApiTags("briefings")
@ApiBearerAuth()
@Controller()
export class BriefingsController {
  constructor(
    private readonly briefings: BriefingsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get("briefings")
  @ApiReturns("BriefingsIndexView")
  @RequirePermission("logbook:view")
  @ApiOperation({ summary: "Le dernier briefing de chaque opération, sans son texte" })
  index(@CurrentUser() user: AuthUser): BriefingsIndexView {
    return this.briefings.index(this.readerOf(user));
  }

  @Get("incidents/:incidentId/briefings")
  @ApiReturns("BriefingsBoardView")
  @RequirePermission("logbook:view")
  @ApiOperation({ summary: "Les briefings d'une opération, du plus récent au plus ancien", description: "Ceux de son côté, et ceux que l'autre lui a donnés, dans le texte choisi pour lui." })
  board(@Param("incidentId") incidentId: string, @CurrentUser() user: AuthUser): BriefingsBoardView {
    return this.attempt(() => this.briefings.board(incidentId, this.readerOf(user)));
  }

  @Post("incidents/:incidentId/briefings")
  @HttpCode(201)
  @ApiReturns("BriefingView", { status: 201 })
  @RequirePermission("logbook:create")
  @ApiOperation({ summary: "Signer un briefing", description: "Il prend le numéro suivant de son côté. Il ne se réécrit pas : le suivant le remplace." })
  @ApiResponse({ status: 400, description: "Opération close, ou briefing qui ne dit pas la situation." })
  @ApiResponse({ status: 403, description: "Ce compte ne tient pas la main courante." })
  fix(@Param("incidentId") incidentId: string, @Body() dto: BriefingPartsDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.briefings.fix(incidentId, dto, this.readerOf(user)));
  }

  @Post("incidents/:incidentId/briefings/:id/give")
  @HttpCode(200)
  @ApiReturns("BriefingView")
  @RequirePermission("logbook:update")
  @ApiOperation({ summary: "Donner une version du briefing à l'autre côté", description: "La redonner remplace ce qu'il lisait. Donnée aux civils, elle ne nomme aucun moyen militaire qu'ils ne voient pas." })
  @ApiResponse({ status: 400, description: "Opération close, briefing retiré, ou texte qui nomme un moyen militaire que les civils ne voient pas." })
  @ApiResponse({ status: 403, description: "Le briefing est celui de l'autre côté." })
  give(@Param("incidentId") incidentId: string, @Param("id") id: string, @Body() dto: BriefingPartsDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.briefings.give(incidentId, id, dto, this.readerOf(user)));
  }

  @Post("incidents/:incidentId/briefings/:id/withdraw")
  @HttpCode(200)
  @ApiReturns("BriefingView")
  @RequirePermission("logbook:update")
  @ApiOperation({ summary: "Retirer un briefing, avec son motif", description: "Il reste au registre et ne fait plus foi." })
  @ApiResponse({ status: 403, description: "Le briefing est celui de l'autre côté." })
  withdraw(@Param("incidentId") incidentId: string, @Param("id") id: string, @Body() dto: WithdrawBriefingDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.briefings.withdraw(incidentId, id, dto.reason, this.readerOf(user)));
  }

  private attempt<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      if (e instanceof BriefingValidationError) throw new BadRequestException(e.message);
      if (e instanceof BriefingNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof BriefingForbiddenError) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): BriefingsReader {
    const means = this.means.readerOf(user);
    return {
      username: user.username,
      role: user.role,
      side: means.civil ? "civil" : "military",
      all: user.role === "superadmin",
      keeps: user.role === "superadmin" || user.permissions.includes("logbook:create"),
      reaches: incidentReach(user, this.domain, this.visibility),
      mask: means.mask,
    };
  }
}
