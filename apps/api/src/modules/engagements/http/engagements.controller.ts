// ============================================================================
// IRIS — adaptateur HTTP du registre des engagements et des deux recherches
//
// Recherche du personnel : `personnel:view` (un Responsable Unité ne lit que
// les personnes de son unité). Recherche des moyens : `equipment:view`.
// Registre des engagements : `assignments:view`. Affecter à un incident :
// `assignments:create`. Libérer : `assignments:update`. Le COIA et le PC FAR
// affectent les gens et les moyens militaires, le PC opérationnel les civils
// (403 sinon) ; un civil ne lit pas ceux des militaires (ADR 0041).
//
// Double garde, comme la file du répartiteur : la permission dit si le rôle
// lit, la doctrine de visibilité dit QUELS incidents. Un incident hors de
// portée est « inconnu » (404) quand on veut y engager ; sur une fiche, il
// devient « Une autre opération » : on sait que la personne est prise, pas où.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignRefusal, assignableSides } from "@/shared/sides";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import {
  EngagementsService,
  type EngagementsBoardView,
  type EngagementsReader,
  type MeansDirectoryView,
  type PeopleDirectoryView,
  type PersonProfileView,
  type VehicleProfileView,
} from "@/modules/engagements/application/engagements.service";
import { EngagementConflictError, EngagementForbiddenError, EngagementNotFoundError, EngagementValidationError } from "@/modules/engagements/domain/engagements";
import { AssignDto, ReleaseDto } from "@/modules/engagements/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof EngagementValidationError) throw new BadRequestException(e.message);
    if (e instanceof EngagementNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof EngagementForbiddenError) throw new ForbiddenException(e.message);
    if (e instanceof EngagementConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

/** Le compte : ses droits, les incidents qu'il voit (portée relue à chaque requête), l'entité qu'il ne quitte pas. */
function readerOf(user: AuthUser, domain: DomainService, visibility: VisibilityService, means: MeansViewService): EngagementsReader {
  // Le Responsable Unité lit la liste de SON unité, résolue côté serveur (sans affectation : personne).
  const only = responsibilityOfRole(user.role) === "unit" ? { kind: "unit" as const, id: user.scope?.unit ?? "" } : undefined;
  const engages = assignableSides(user.role);
  return {
    seesHolder: means.readerOf(user).sees,
    mayNotEngage: (kind, id) => {
      const side = domain.sideOf(kind, id) ?? "military";
      return engages.includes(side) ? null : assignRefusal(side);
    },
    username: user.username,
    canAssign: holds(user, "assignments:create"),
    canRelease: holds(user, "assignments:update"),
    sees: incidentReach(user, domain, visibility),
    ...(only ? { only } : {}),
  };
}

@ApiTags("directory")
@ApiBearerAuth()
@Controller("directory")
export class DirectoryController {
  constructor(
    private readonly engagements: EngagementsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly meansView: MeansViewService,
  ) {}

  @Get("people")
  @ApiReturns("PeopleDirectoryView")
  @RequirePermission("personnel:view")
  @ApiOperation({
    summary: "Toutes les personnes de la station (unités, hôpitaux, abris, morgues) avec leur engagement en cours",
    description: "Servi en entier : la recherche (nom, matricule, spécialité, compétence) se fait à l'écran. Un Responsable Unité ne reçoit que son unité.",
  })
  people(@CurrentUser() user: AuthUser): PeopleDirectoryView {
    return this.engagements.people(readerOf(user, this.domain, this.visibility, this.meansView));
  }

  @Get("people/:id")
  @ApiReturns("PersonProfileView")
  @RequirePermission("personnel:view")
  @ApiOperation({ summary: "La fiche d'une personne : son histoire et ses engagements — 404 si inconnue ou hors de l'unité du lecteur" })
  person(@Param("id") id: string, @CurrentUser() user: AuthUser): PersonProfileView {
    return run(() => this.engagements.person(id, readerOf(user, this.domain, this.visibility, this.meansView)));
  }

  @Get("means")
  @ApiReturns("MeansDirectoryView")
  @RequirePermission("equipment:view")
  @ApiOperation({
    summary: "Tous les véhicules et tout le matériel des parcs de la station, avec ce qui est engagé",
    description: "Servi en entier : la recherche (désignation, immatriculation, catégorie, entité) se fait à l'écran.",
  })
  means(@CurrentUser() user: AuthUser): MeansDirectoryView {
    return this.engagements.means(readerOf(user, this.domain, this.visibility, this.meansView));
  }

  @Get("means/vehicles/:id")
  @ApiReturns("VehicleProfileView")
  @RequirePermission("equipment:view")
  @ApiOperation({ summary: "La fiche d'un véhicule : son histoire et ses engagements — 404 si inconnu" })
  vehicle(@Param("id") id: string, @CurrentUser() user: AuthUser): VehicleProfileView {
    return run(() => this.engagements.vehicle(id, readerOf(user, this.domain, this.visibility, this.meansView)));
  }
}

@ApiTags("engagements")
@ApiBearerAuth()
@Controller("engagements")
export class EngagementsController {
  constructor(
    private readonly engagements: EngagementsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly meansView: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("EngagementsBoardView")
  @RequirePermission("assignments:view")
  @ApiOperation({ summary: "Le registre des engagements des incidents que le compte voit : ouverts (la relève d'abord), puis clos" })
  board(@CurrentUser() user: AuthUser): EngagementsBoardView {
    return this.engagements.board(readerOf(user, this.domain, this.visibility, this.meansView));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("EngagementsBoardView", { status: 201 })
  @RequirePermission("assignments:create")
  @ApiOperation({
    summary: "Engager des personnes, des véhicules ou du matériel sur un incident ouvert — tout le lot, ou rien",
    description:
      "404 si l'incident ou une ressource est inconnu (ou l'incident hors de portée) ; 409 si l'incident est clos, si une personne ou un véhicule est déjà engagé ou indisponible, ou si le stock ne suffit pas. Le matériel sort du parc par le journal des mouvements.",
  })
  assign(@Body() dto: AssignDto, @CurrentUser() user: AuthUser): EngagementsBoardView {
    return run(() => this.engagements.assign(dto, readerOf(user, this.domain, this.visibility, this.meansView)));
  }

  @Post("release")
  @HttpCode(200)
  @ApiReturns("EngagementsBoardView")
  @RequirePermission("assignments:update")
  @ApiOperation({
    summary: "Libérer des engagements : les personnes et véhicules reviennent (disponible, repos ou maintenance), le matériel rentre au parc",
    description: "Tout le lot, ou rien. 409 si un engagement est déjà libéré ; 404 s'il est inconnu ou sur un incident hors de portée.",
  })
  release(@Body() dto: ReleaseDto, @CurrentUser() user: AuthUser): EngagementsBoardView {
    return run(() => this.engagements.release(dto, readerOf(user, this.domain, this.visibility, this.meansView)));
  }
}
