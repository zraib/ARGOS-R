// ============================================================================
// IRIS — adaptateur HTTP du relevé des dommages
//
// Lire : `damage:view`, pour les opérations que le compte voit. Ouvrir une fiche : `damage:create`. Réévaluer :
// `damage:update`. Retirer une fiche : `damage:delete` (le seul Super
// Administrateur). Donner le travail qui remet un lieu en état :
// `workorders:create` (ADR 0095). L'évaluateur est le compte de la session, l'heure celle du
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
import { NewAssessmentDto, ReassessmentDto, RelocateDto, RepairDto } from "@/modules/damage/http/dto";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { OrderService } from "@/modules/orders/application/order.service";
import { orderActorOf, orderError } from "@/modules/orders/http/caller";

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
    private readonly means: MeansViewService,
    private readonly orders: OrderService,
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

  /** Le relevé de ce compte après un geste, chaque lieu avec le travail qui le remet en état. */
  private answer(user: AuthUser, fn: (reader: DamageReader) => DamageBoardView): Promise<DamageBoardView> {
    const means = this.means.readerOf(user);
    return this.damage.withRepairs(run(() => fn(this.readerOf(user))), (id) => means.sees("unit", id));
  }

  @Get()
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:view")
  @ApiOperation({ summary: "Relevé des dommages des opérations que le compte voit, la dernière évaluation d'abord" })
  board(@CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    return this.answer(user, (reader) => this.damage.view(reader));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("DamageBoardView", { status: 201 })
  @RequirePermission("damage:create")
  @ApiOperation({ summary: "Ouvrir une fiche d'évaluation sur une opération en cours (l'évaluateur est le compte de la session) — 409 si l'opération est close" })
  record(@Body() dto: NewAssessmentDto, @CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    return this.answer(user, (reader) => this.damage.record(dto, reader));
  }

  @Patch(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:update")
  @ApiOperation({ summary: "Réévaluer une fiche : l'évaluation en vigueur passe dans l'historique — 404 si la fiche n'existe pas" })
  reassess(@Param("id") id: string, @Body() dto: ReassessmentDto, @CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    return this.answer(user, (reader) => this.damage.reassess(id, dto, reader));
  }

  @Put(":id/site")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:update")
  @ApiOperation({ summary: "Corriger ce qu'est une fiche, son point ou son opération, sans toucher au constat" })
  relocate(@Param("id") id: string, @Body() dto: RelocateDto, @CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    return this.answer(user, (reader) => this.damage.relocate(id, dto, reader));
  }

  @Post(":id/repair")
  @HttpCode(201)
  @ApiReturns("DamageBoardView", { status: 201 })
  @RequirePermission("workorders:create")
  @ApiOperation({ summary: "Ouvrir le bon de travail qui remet ce lieu en état — 409 si un travail y est déjà en cours, ou si l'opération est close" })
  async repair(@Param("id") id: string, @Body() dto: RepairDto, @CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    // Qui ne lit pas le relevé n'apprend pas qu'une fiche existe.
    if (!holds(user, "damage:view")) throw new NotFoundException(`Fiche ${id} introuvable.`);
    const { incidentId } = run(() => this.damage.toRepair(id, this.readerOf(user)));
    await this.orders.create({ ...dto, incidentId, damageId: id }, orderActorOf(user)).catch(orderError);
    return this.answer(user, (reader) => this.damage.view(reader));
  }

  @Delete(":id")
  @ApiReturns("DamageBoardView")
  @RequirePermission("damage:delete")
  @ApiOperation({ summary: "Retirer une fiche (saisie en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<DamageBoardView> {
    return this.answer(user, (reader) => this.damage.remove(id, reader));
  }
}
