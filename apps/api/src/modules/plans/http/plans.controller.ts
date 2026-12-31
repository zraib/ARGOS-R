// ============================================================================
// IRIS — adaptateur HTTP du registre des plans
//
// Lire : `plans:view`. Inscrire un plan : `plans:create`. Modifier son
// contenu, le faire changer d'état, le déclencher ou le lever :
// `plans:update`. Retirer un plan : `plans:delete` (le seul Super
// Administrateur). L'auteur est le compte de la session, l'heure celle du
// serveur. Les écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { PlansService, type PlansRegisterView, type PlansRights } from "@/modules/plans/application/plans.service";
import { PlanNotFoundError, PlanStateError, PlanValidationError } from "@/modules/plans/domain/plans";
import { NewPlanDto, PlanActivationDto, PlanContentDto, PlanStatusDto } from "@/modules/plans/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

function rightsOf(user: AuthUser): PlansRights {
  return {
    canCreate: holds(user, "plans:create"),
    canEdit: holds(user, "plans:update"),
    canEnforce: holds(user, "plans:archive"),
    canCommand: holds(user, "orsec:update"),
    canDelete: holds(user, "plans:delete"),
  };
}

/** Mettre un plan en vigueur l'arrête comme référence : ce n'est ni le rédiger, ni le déclencher. */
function enforces(user: AuthUser): void {
  if (!holds(user, "plans:archive")) {
    throw new ForbiddenException("Mettre un plan en vigueur ou l'en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général.");
  }
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PlanValidationError) throw new BadRequestException(e.message);
    if (e instanceof PlanNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof PlanStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("plans")
@ApiBearerAuth()
@Controller("plans")
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:view")
  @ApiOperation({ summary: "Registre des plans : les déclenchés d'abord, puis par état et par nom" })
  register(@CurrentUser() user: AuthUser): PlansRegisterView {
    return this.plans.view(rightsOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("PlansRegisterView", { status: 201 })
  @RequirePermission("plans:create")
  @ApiOperation({ summary: "Inscrire un plan (brouillon par défaut)" })
  create(@Body() dto: NewPlanDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    if (dto.status === "active") enforces(user);
    return run(() => this.plans.create(dto, user.username, rightsOf(user)));
  }

  @Patch(":id")
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:create")
  @ApiOperation({ summary: "Modifier le contenu d'un plan en brouillon ou en révision — 409 en vigueur ou expiré" })
  // Réécrire un plan, c'est le rédiger : ceux qui le mettent en vigueur n'en changent pas le texte.
  edit(@Param("id") id: string, @Body() dto: PlanContentDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.edit(id, dto, user.username, rightsOf(user)));
  }

  @Post(":id/status")
  @HttpCode(200)
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:update")
  @ApiOperation({
    summary: "Faire changer un plan d'état — 409 si le passage n'est pas permis ou si le plan est déclenché",
    description: "Rédiger et soumettre : `plans:update`. Mettre en vigueur, rouvrir ou faire expirer un plan en vigueur : `plans:archive` en plus (commandement, chefs de PC, Wali, Secrétariat Général). Le déclencher : `orsec:update`.",
  })
  @ApiResponse({ status: 403, description: "Mettre un plan en vigueur ou l'en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général." })
  setStatus(@Param("id") id: string, @Body() dto: PlanStatusDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    if (dto.status === "active" || this.plans.statusOf(id) === "active") enforces(user);
    return run(() => this.plans.setStatus(id, dto.status, user.username, rightsOf(user)));
  }

  @Post(":id/activation")
  @HttpCode(200)
  @ApiReturns("PlansRegisterView")
  @RequirePermission("orsec:update")
  @ApiOperation({ summary: "Déclencher ou lever un plan en vigueur ; la main courante ORSEC l'inscrit — 409 si déjà dans cet état" })
  setActivation(@Param("id") id: string, @Body() dto: PlanActivationDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.setTriggered(id, dto.active, user.username, rightsOf(user)));
  }

  @Delete(":id")
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:delete")
  @ApiOperation({ summary: "Retirer un plan (inscription en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.remove(id, rightsOf(user)));
  }
}
