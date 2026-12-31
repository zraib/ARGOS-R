// ============================================================================
// IRIS — adaptateur HTTP de la file du répartiteur
//
// Lire la file : `dispatch:view`. Inscrire un besoin : `dispatch:create`.
// Annuler un besoin : `dispatch:update`. Servir un besoin émet un ordre vers
// l'unité : il faut `dispatch:update` ET `missions:create`, comme pour engager
// une unité depuis l'écran.
//
// Double garde, comme les formulaires ICS : la permission dit si le rôle lit
// la file, la doctrine de visibilité dit QUELS besoins — ceux des incidents
// que le compte voit. Hors de sa portée, un besoin ou un incident est
// « introuvable » (404), jamais « interdit » : la réponse ne lui apprend pas
// qu'il existe.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignableSides } from "@/shared/sides";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { DispatchService, type DispatchBoardView, type DispatchReader } from "@/modules/dispatch/application/dispatch.service";
import { NeedNotFoundError, NeedOwnerError, NeedStateError, NeedValidationError } from "@/modules/dispatch/domain/needs";
import { CancelNeedDto, NewNeedDto, ServeNeedDto } from "@/modules/dispatch/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
async function run<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NeedValidationError) throw new BadRequestException(e.message);
    if (e instanceof NeedNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof NeedStateError) throw new ConflictException(e.message);
    if (e instanceof NeedOwnerError) throw new ForbiddenException(e.message);
    throw e;
  }
}

@ApiTags("dispatch")
@ApiBearerAuth()
@Controller("dispatch/needs")
export class DispatchController {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : ses droits ici, son rôle d'émetteur, et les incidents qu'il voit (portée relue à chaque requête). */
  private readerOf(user: AuthUser): DispatchReader {
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
    const seen = new Map<string, boolean>();
    // L'entité de l'émetteur vient de la portée résolue côté serveur, jamais du corps de la requête.
    const kind = responsibilityOfRole(user.role);
    const entity = kind ? user.scope?.[kind] : undefined;
    const means = this.means.readerOf(user);
    return {
      username: user.username,
      side: means.civil ? "civil" : "military",
      engages: assignableSides(user.role),
      seesUnit: (unitId) => means.sees("unit", unitId),
      issuer: { role: user.role, userId: user.username, ...(entity ? { entity } : {}) },
      rights: {
        canCreate: holds(user, "dispatch:create"),
        canEdit: holds(user, "dispatch:update"),
        canEngage: holds(user, "assignments:create"),
      },
      sees: (incidentId) => {
        let ok = seen.get(incidentId);
        if (ok === undefined) {
          const inc = this.domain.findIncident(incidentId);
          ok = inc !== undefined && this.visibility.canSeeIncident(inc, scope, (x) => this.domain.entitiesOnIncident(x));
          seen.set(incidentId, ok);
        }
        return ok;
      },
    };
  }

  @Get()
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:view")
  @ApiOperation({ summary: "Besoins de la file des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui en sont sortis" })
  board(@CurrentUser() user: AuthUser): DispatchBoardView {
    return this.dispatch.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("DispatchBoardView", { status: 201 })
  @RequirePermission("dispatch:create")
  @ApiOperation({
    summary: "Inscrire un besoin dans la file, pour un incident visible — 404 si l'incident est inconnu ou hors de portée",
    description: "`to` dit à qui l'on demande. Une demande aux militaires prévient le chef du PC FAR de l'incident et le COIA ; une demande au PC opérationnel, sa cellule opérations et sa cellule logistique.",
  })
  create(@Body() dto: NewNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.create(dto, this.readerOf(user)));
  }

  @Post(":id/serve")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("assignments:create")
  @ApiOperation({
    summary: "Servir un besoin : affecter une unité libre à l'incident, et sortir le besoin de la file",
    description: "Le COIA et le PC FAR engagent les unités militaires, le PC opérationnel les unités civiles (403 sinon). Une unité militaire qui sert une demande civile est partagée avec les civils de l'incident. Il revient dans la file si l'unité refuse l'ordre ou si son émetteur la relève. 409 si le besoin n'attend plus ou si l'unité est déjà engagée.",
  })
  serve(@Param("id") id: string, @Body() dto: ServeNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.serve(id, dto, this.readerOf(user)));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:create")
  @ApiOperation({
    summary: "Annuler un besoin qui attend, motif à l'appui — 409 s'il est servi (relever l'unité d'abord) ou déjà annulé",
    description: "Celui qui l'a inscrit retire le sien ; `dispatch:update` retire ceux des autres, et refuse une demande adressée à son côté : l'auteur est prévenu du motif.",
  })
  @ApiResponse({ status: 403, description: "Le besoin d'un autre, sans `dispatch:update`." })
  cancel(@Param("id") id: string, @Body() dto: CancelNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.cancel(id, dto.reason, this.readerOf(user)));
  }
}
