// ============================================================================
// IRIS — adaptateur HTTP du relevé des dommages
//
// Lire : `damage:view`, pour les opérations que le compte voit. Ouvrir une fiche : `damage:create`. Réévaluer :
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
  Put,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { DamageService, type DamageBoardView, type DamageReader } from "@/modules/damage/application/damage.service";
import { DamageNotFoundError, DamageStateError, DamageValidationError } from "@/modules/damage/domain/damage";
import { NewAssessmentDto, ReassessmentDto, RelocateDto } from "@/modules/damage/http/dto";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { VisibilityService } from "@/modules/domain/visibility.service";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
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
  constructor(
    private readonly damage: DamageService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  private readerOf(user: AuthUser): DamageReader {
    return {
      username: user.username,
      canRecord: holds(user, "damage:create"),
      canReassess: holds(user, "damage:update"),
      canDelete: holds(user, "damage:delete"),
      reaches: incidentReach(user, this.domain, this.visibility),
    };
  }

  @Get()
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:view")
  @ApiOperation({ summary: "Relevé des dommages des opérations que le compte voit, la dernière évaluation d'abord" })
  board(@CurrentUser() user: AuthUser): DamageBoardView {
    return this.damage.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("DamageBoardView", { status: 201 })
  @RequirePermission("damage:create")
  @ApiOperation({ summary: "Ouvrir une fiche d'évaluation sur une opération en cours (l'évaluateur est le compte de la session) — 409 si l'opération est close" })
  record(@Body() dto: NewAssessmentDto, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.record(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:update")
  @ApiOperation({ summary: "Réévaluer une fiche : l'évaluation en vigueur passe dans l'historique — 404 si la fiche n'existe pas" })
  reassess(@Param("id") id: string, @Body() dto: ReassessmentDto, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.reassess(id, dto, this.readerOf(user)));
  }

  @Put(":id/site")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:update")
  @ApiOperation({ summary: "Corriger ce qu'est une fiche, son point ou son opération, sans toucher au constat" })
  relocate(@Param("id") id: string, @Body() dto: RelocateDto, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.relocate(id, dto, this.readerOf(user)));
  }

  @Delete(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:delete")
  @ApiOperation({ summary: "Retirer une fiche (saisie en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): DamageBoardView {
    return run(() => this.damage.remove(id, this.readerOf(user)));
  }
}
