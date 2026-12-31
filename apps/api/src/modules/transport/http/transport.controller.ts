// ============================================================================
// IRIS — adaptateur HTTP des mouvements de transport
//
// Lire les mouvements : `dispatch:view`. Inscrire un mouvement :
// `dispatch:create`. Le modifier, le faire partir, déclarer un point de
// situation ou l'arrivée, l'annuler : `dispatch:update`. Les véhicules nommés
// proposés pour composer un mouvement ne sont servis qu'à un compte qui lit
// aussi l'équipement (`equipment:view`).
//
// Double garde, comme la file du répartiteur : la permission dit si le rôle
// lit les mouvements, la doctrine de visibilité dit LESQUELS — ceux des
// incidents que le compte voit. Hors de sa portée, un mouvement ou un incident
// est « introuvable » (404), jamais « interdit ».
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { TransportService, type TransportBoardView, type TransportReader } from "@/modules/transport/application/transport.service";
import { TransportNotFoundError, TransportStateError, TransportValidationError } from "@/modules/transport/domain/movement";
import { CancelTransportDto, TransportChangeDto, NewTransportDto, TransportReportDto } from "@/modules/transport/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
async function run<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof TransportValidationError) throw new BadRequestException(e.message);
    if (e instanceof TransportNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof TransportStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("transport")
@ApiBearerAuth()
@Controller("transport/movements")
export class TransportController {
  constructor(
    private readonly transport: TransportService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : ses droits ici, et les incidents qu'il voit (portée relue à chaque requête). */
  private readerOf(user: AuthUser): TransportReader {
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
    const seen = new Map<string, boolean>();
    const means = this.means.readerOf(user);
    return {
      side: means.civil ? "civil" : "military",
      seesHolder: means.sees,
      username: user.username,
      canCreate: holds(user, "dispatch:create"),
      canEdit: holds(user, "dispatch:update"),
      seesFleet: holds(user, "equipment:view"),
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
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:view")
  @ApiOperation({ summary: "Mouvements de transport des incidents que le compte voit : en route d'abord, puis prévus, puis arrivés et annulés, avec leur avancement et leur position du moment" })
  board(@CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return this.transport.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("TransportBoardView", { status: 201 })
  @RequirePermission("dispatch:create")
  @ApiOperation({ summary: "Inscrire un mouvement pour un incident visible, prévu ou parti à l'instant — 404 si l'incident ou un véhicule est inconnu" })
  create(@Body() dto: NewTransportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.create(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Modifier un mouvement prévu ou en route — 409 s'il est arrivé ou annulé, ou pour la durée d'un mouvement déjà parti" })
  update(@Param("id") id: string, @Body() dto: TransportChangeDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    if (Object.values(dto).every((v) => v === undefined)) throw new BadRequestException("Rien à modifier.");
    return run(() => this.transport.update(id, dto, this.readerOf(user)));
  }

  @Post(":id/depart")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Départ d'un mouvement prévu : le serveur fixe l'heure de départ et l'arrivée prévue — 409 s'il n'est pas prévu" })
  depart(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.depart(id, this.readerOf(user)));
  }

  @Post(":id/report")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Point de situation d'un mouvement en route : position, temps restant, observation — 409 s'il n'est pas en route" })
  report(@Param("id") id: string, @Body() dto: TransportReportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.report(id, dto, this.readerOf(user)));
  }

  @Post(":id/arrive")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Arrivée d'un mouvement en route — 409 s'il n'est pas en route" })
  arrive(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.arrive(id, this.readerOf(user)));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Annuler un mouvement prévu ou en route, motif à l'appui — 409 s'il est arrivé ou déjà annulé" })
  cancel(@Param("id") id: string, @Body() dto: CancelTransportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.cancel(id, dto.reason, this.readerOf(user)));
  }
}
