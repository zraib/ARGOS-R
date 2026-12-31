// ============================================================================
// IRIS — adaptateur HTTP du journal des mouvements de stock
//
// Lire le journal : `equipment:view`, comme l'inventaire qu'il explique.
// Inscrire un mouvement : `equipment:create`. Un Responsable Équipement
// n'inscrit que pour le parc qui lui est affecté (lu dans la portée résolue
// côté serveur, jamais dans la requête) : hors de son parc, 403, comme les
// routes de gestion des parcs.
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
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { InventoryService, type InventoryBoardView, type InventoryReader } from "@/modules/inventory/application/inventory.service";
import {
  MovementNotFoundError,
  MovementScopeError,
  MovementStateError,
  MovementValidationError,
} from "@/modules/inventory/domain/movements";
import { NewMovementDto } from "@/modules/inventory/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof MovementValidationError) throw new BadRequestException(e.message);
    if (e instanceof MovementNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof MovementStateError) throw new ConflictException(e.message);
    if (e instanceof MovementScopeError) throw new ForbiddenException(e.message);
    throw e;
  }
}

@ApiTags("inventory")
@ApiBearerAuth()
@Controller("inventory/movements")
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : son droit d'écrire, son parc s'il en répond, et les incidents qu'il voit (portée relue à chaque requête). */
  private readerOf(user: AuthUser): InventoryReader {
    const restricted = responsibilityOfRole(user.role) === "equipment";
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
    const seen = new Map<string, boolean>();
    const means = this.means.readerOf(user);
    return {
      seesPark: (unitId) => means.sees("unit", unitId),
      tends: (unitId) => this.means.maintains(user, this.means.sideOf("unit", unitId)),
      username: user.username,
      canRecord: holds(user, "equipment:create"),
      restricted,
      park: restricted ? user.scope?.equipment ?? null : null,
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
  @ApiReturns("InventoryBoardView")
  @RequirePermission("equipment:view")
  @ApiOperation({ summary: "Journal des mouvements de stock des parcs d'équipement, du plus récent au plus ancien (500 au plus)" })
  board(@CurrentUser() user: AuthUser): InventoryBoardView {
    return this.inventory.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("InventoryBoardView", { status: 201 })
  @RequirePermission("equipment:create")
  @ApiOperation({
    summary: "Inscrire un mouvement de stock (entrée, sortie, transfert, correction) et faire varier le stock du parc",
    description: "409 si une sortie ou un transfert prend plus que le stock, ou si une correction ne change rien. 404 si l'article, le parc destinataire ou l'incident est inconnu (ou l'incident hors de portée).",
  })
  @ApiResponse({ status: 403, description: "Responsable Équipement : l'article n'est pas dans son parc, ou aucun parc ne lui est affecté." })
  record(@Body() dto: NewMovementDto, @CurrentUser() user: AuthUser): InventoryBoardView {
    return run(() => this.inventory.record(dto, this.readerOf(user)));
  }
}
