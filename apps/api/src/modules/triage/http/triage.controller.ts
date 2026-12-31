// ============================================================================
// IRIS — adaptateur HTTP du triage de masse
//
// Lire : `triage:view`. Ouvrir un point de tri, enregistrer une victime :
// `triage:create`. Retrier, faire avancer une victime, renommer, fermer ou
// rouvrir un point : `triage:update`. Retirer une fiche ou un point vide :
// `triage:delete` (le seul Super Administrateur). L'auteur est le compte de
// la session, l'heure celle du serveur. Les écritures sont journalisées par
// l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { TriageService, type TriageBoardView, type TriageRights } from "@/modules/triage/application/triage.service";
import { TriageNotFoundError, TriageStateError, TriageValidationError } from "@/modules/triage/domain/triage";
import { MoveDto, NewPointDto, NewVictimDto, PointChangeDto, RetriageDto } from "@/modules/triage/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

function rightsOf(user: AuthUser): TriageRights {
  return {
    canRecord: holds(user, "triage:create"),
    canUpdate: holds(user, "triage:update"),
    canDelete: holds(user, "triage:delete"),
  };
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof TriageValidationError) throw new BadRequestException(e.message);
    if (e instanceof TriageNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof TriageStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("triage")
@ApiBearerAuth()
@Controller("triage")
export class TriageController {
  constructor(
    private readonly triage: TriageService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:view")
  @ApiOperation({ summary: "Tableau du triage : points de tri et fiches des victimes" })
  board(@CurrentUser() user: AuthUser): TriageBoardView {
    // Une victime reste suivie ; l'hôpital militaire qui la reçoit ne se nomme pas à un civil (ADR 0041).
    return this.means.readerOf(user).mask(this.triage.view(rightsOf(user)));
  }

  @Post("points")
  @HttpCode(201)
  @ApiReturns("TriageBoardView", { status: 201 })
  @RequirePermission("triage:create")
  @ApiOperation({ summary: "Ouvrir un point de tri — 409 si un point ouvert porte déjà ce nom" })
  openPoint(@Body() dto: NewPointDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.openPoint(dto.name, user.username, rightsOf(user))));
  }

  @Patch("points/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Renommer, fermer ou rouvrir un point de tri" })
  changePoint(@Param("id") id: string, @Body() dto: PointChangeDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.changePoint(id, dto, rightsOf(user))));
  }

  @Delete("points/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:delete")
  @ApiOperation({ summary: "Retirer un point ouvert par erreur — 409 s'il a des fiches ; Super Administrateur seulement" })
  removePoint(@Param("id") id: string, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.removePoint(id, rightsOf(user))));
  }

  @Post("victims")
  @HttpCode(201)
  @ApiReturns("TriageBoardView", { status: 201 })
  @RequirePermission("triage:create")
  @ApiOperation({ summary: "Enregistrer une victime triée — 409 si l'étiquette est déjà prise ou le point fermé" })
  record(@Body() dto: NewVictimDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.record(dto, user.username, rightsOf(user))));
  }

  @Post("victims/:id/retriage")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Retrier une victime sur site ou en évacuation — 409 une fois admise ou laissée libre" })
  retriage(@Param("id") id: string, @Body() dto: RetriageDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.retriage(id, dto, user.username, rightsOf(user))));
  }

  @Post("victims/:id/stage")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Faire avancer une victime : évacuation, admission, sortie, retour sur site — 409 si le passage n'est pas permis" })
  move(@Param("id") id: string, @Body() dto: MoveDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.move(id, dto, user.username, rightsOf(user))));
  }

  @Delete("victims/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:delete")
  @ApiOperation({ summary: "Retirer une fiche (saisie en double) — Super Administrateur seulement" })
  removeVictim(@Param("id") id: string, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => this.triage.removeVictim(id, rightsOf(user))));
  }
}
