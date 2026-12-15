// ============================================================================
// IRIS — adaptateur HTTP du relevé des dommages
//
// Lire : `damage:view`. Ouvrir une fiche : `damage:create`. Réévaluer :
// `damage:update`. Retirer une fiche : `damage:delete` (le seul Super
// Administrateur). L'évaluateur est le compte de la session, l'heure celle du
// serveur. Les écritures sont journalisées par l'intercepteur d'audit global.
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
import { DamageService, type DamageBoardView, type DamageRights } from "@/modules/damage/application/damage.service";
import { DamageNotFoundError, DamageStateError, DamageValidationError } from "@/modules/damage/domain/damage";
import { NewAssessmentDto, ReassessmentDto } from "@/modules/damage/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

function rightsOf(user: AuthUser): DamageRights {
  return {
    canRecord: holds(user, "damage:create"),
    canReassess: holds(user, "damage:update"),
    canDelete: holds(user, "damage:delete"),
  };
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof DamageValidationError) throw new BadRequestException(e.message);
    if (e instanceof DamageNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof DamageStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("damage")
@ApiBearerAuth()
@Controller("damage")
export class DamageController {
  constructor(private readonly damage: DamageService) {}

  @Get()
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:view")
  @ApiOperation({ summary: "Relevé des dommages : une fiche par bâtiment évalué, la dernière évaluée d'abord" })
  board(@CurrentUser() user: AuthUser): DamageBoardView {
    return this.damage.view(rightsOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("DamageBoardView", { status: 201 })
  @RequirePermission("damage:create")
  @ApiOperation({ summary: "Ouvrir une fiche d'évaluation (l'évaluateur est le compte de la session)" })
  record(@Body() dto: NewAssessmentDto, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.record(dto, user.username, rightsOf(user)));
  }

  @Patch(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:update")
  @ApiOperation({ summary: "Réévaluer une fiche : l'évaluation en vigueur passe dans l'historique — 404 si la fiche n'existe pas" })
  reassess(@Param("id") id: string, @Body() dto: ReassessmentDto, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.reassess(id, dto, user.username, rightsOf(user)));
  }

  @Delete(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:delete")
  @ApiOperation({ summary: "Retirer une fiche (saisie en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.remove(id, rightsOf(user)));
  }
}
