// ============================================================================
// IRIS — adaptateur HTTP de la main courante (ADR 0090)
//
// Lire : `logbook:view`, pour les opérations que le compte voit ; chacun lit la
// main courante de son côté et ce que l'autre en montre. Écrire : le COIA, le
// PC FAR, le PC tactique, et le Secrétariat, les Opérations et la Logistique du
// PC opérationnel. Il n'y a pas de route pour effacer : une ligne se raye.
// ============================================================================

import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { LogForbiddenError, LogbookService, type LogbookReader, type LogbookView } from "@/modules/logbook/application/logbook.service";
import { LogNotFoundError, LogValidationError } from "@/modules/logbook/domain/logbook";
import { LogEntryDto, StrikeLogEntryDto } from "@/modules/logbook/http/dto";

@ApiTags("logbook")
@ApiBearerAuth()
@Controller("incidents/:incidentId/logbook")
export class LogbookController {
  constructor(
    private readonly logbook: LogbookService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("LogbookView")
  @RequirePermission("logbook:view")
  @ApiOperation({ summary: "La main courante d'une opération, de la ligne la plus récente à la plus ancienne" })
  read(@Param("incidentId") incidentId: string, @CurrentUser() user: AuthUser): LogbookView {
    return this.attempt(() => this.logbook.view(incidentId, this.readerOf(user)));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("LogEntryView", { status: 201 })
  @RequirePermission("logbook:create")
  @ApiOperation({ summary: "Inscrire un événement ou une action, à l'heure où cela a eu lieu" })
  @ApiResponse({ status: 400, description: "Opération close, heure à venir, ligne vide, ou texte partagé qui nomme un moyen militaire que les civils ne voient pas." })
  @ApiResponse({ status: 403, description: "Ce compte ne tient pas la main courante de ce côté." })
  record(@Param("incidentId") incidentId: string, @Body() dto: LogEntryDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.logbook.record(incidentId, dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("LogEntryView")
  @RequirePermission("logbook:update")
  @ApiOperation({ summary: "Corriger une ligne, ou changer qui la lit", description: "La ligne se donne en entier. Ce qu'elle disait avant reste lisible de son côté." })
  @ApiResponse({ status: 400, description: "Opération close, heure à venir, ligne vide, ou texte partagé qui nomme un moyen militaire que les civils ne voient pas." })
  @ApiResponse({ status: 403, description: "Ce compte ne tient pas la main courante de ce côté." })
  amend(@Param("incidentId") incidentId: string, @Param("id") id: string, @Body() dto: LogEntryDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.logbook.amend(incidentId, id, dto, this.readerOf(user)));
  }

  @Post(":id/strike")
  @HttpCode(200)
  @ApiReturns("LogEntryView")
  @RequirePermission("logbook:update")
  @ApiOperation({ summary: "Rayer une ligne, avec son motif", description: "Elle reste dans la main courante, barrée." })
  @ApiResponse({ status: 403, description: "Ce compte ne tient pas la main courante de ce côté." })
  strike(@Param("incidentId") incidentId: string, @Param("id") id: string, @Body() dto: StrikeLogEntryDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.logbook.strike(incidentId, id, dto.reason, this.readerOf(user)));
  }

  private attempt<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      if (e instanceof LogValidationError) throw new BadRequestException(e.message);
      if (e instanceof LogNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof LogForbiddenError) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): LogbookReader {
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
