// ============================================================================
// IRIS — adaptateur HTTP du registre des plans
//
// Lire : `plans:view`. Inscrire un plan et en modifier le contenu :
// `plans:create`. Le faire changer d'état : `plans:update` ; le mettre en
// vigueur ou l'en sortir : `plans:archive`. Le déclencher ou le lever :
// `orsec:update`. Cocher une action : la fonction qui s'en charge. Retirer un plan : `plans:delete` (le seul Super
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
  Inject,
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
import { PlanForbiddenError, PlansService, type PlansReader, type PlansRegisterView } from "@/modules/plans/application/plans.service";
import { PlanNotFoundError, PlanStateError, PlanValidationError } from "@/modules/plans/domain/plans";
import { NewPlanDto, PlanActionDoneDto, PlanActivationDto, PlanContentDto, PlanStatusDto } from "@/modules/plans/http/dto";
import { PLANS_INCIDENTS, type PlansIncidents } from "@/modules/plans/ports/plans.ports";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PlanValidationError) throw new BadRequestException(e.message);
    if (e instanceof PlanForbiddenError) throw new ForbiddenException(e.message);
    if (e instanceof PlanNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof PlanStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("plans")
@ApiBearerAuth()
@Controller("plans")
export class PlansController {
  constructor(
    private readonly plans: PlansService,
    @Inject(PLANS_INCIDENTS) private readonly incidents: Pick<PlansIncidents<AuthUser>, "reach">,
  ) {}

  @Get()
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:view")
  @ApiOperation({ summary: "Registre des plans : les déclenchés d'abord, puis par état et par nom" })
  register(@CurrentUser() user: AuthUser): PlansRegisterView {
    return this.plans.view(this.reader(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("PlansRegisterView", { status: 201 })
  @RequirePermission("plans:create")
  @ApiOperation({ summary: "Inscrire un plan (brouillon par défaut) — une action au moins pour l'inscrire en vigueur" })
  create(@Body() dto: NewPlanDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.create(dto, this.reader(user)));
  }

  @Patch(":id")
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:create")
  @ApiOperation({ summary: "Modifier le contenu d'un plan en brouillon ou en révision — 409 en vigueur ou expiré" })
  // Réécrire un plan, c'est le rédiger : ceux qui le mettent en vigueur n'en changent pas le texte.
  edit(@Param("id") id: string, @Body() dto: PlanContentDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.edit(id, dto, this.reader(user)));
  }

  @Post(":id/status")
  @HttpCode(200)
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:update")
  @ApiOperation({
    summary: "Faire changer un plan d'état — 409 si le passage n'est pas permis, si le plan est déclenché, ou s'il n'a ni action ni territoire",
    description:
      "Rédiger et soumettre : `plans:update`. Mettre en vigueur, rouvrir ou faire expirer un plan en vigueur : `plans:archive` en plus (commandement, chefs de PC, Wali, Secrétariat Général), dans sa région pour un compte de région. Le déclencher : `orsec:update`.",
  })
  @ApiResponse({ status: 403, description: "Mettre un plan en vigueur ou l'en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général." })
  setStatus(@Param("id") id: string, @Body() dto: PlanStatusDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.setStatus(id, dto.status, this.reader(user)));
  }

  @Post(":id/activation")
  @HttpCode(200)
  @ApiReturns("PlansRegisterView")
  @RequirePermission("orsec:update")
  @ApiOperation({
    summary: "Déclencher un plan en vigueur, pour une opération ou à titre préventif, ou le lever — 409 si déjà dans cet état",
    description: "Ceux à qui le plan confie une action sont prévenus ; la main courante ORSEC et le fil de l'opération l'inscrivent. Un compte de région déclenche les plans de sa région.",
  })
  setActivation(@Param("id") id: string, @Body() dto: PlanActivationDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => (dto.active ? this.plans.trigger(id, dto.incidentId, this.reader(user)) : this.plans.standDown(id, this.reader(user))));
  }

  @Post(":id/actions/:actionId")
  @HttpCode(200)
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:view")
  @ApiOperation({
    summary: "Cocher une action d'un plan déclenché, ou la décocher — 403 si elle revient à une autre fonction",
    description: "La fonction qui s'en charge, ou un compte qui tient la main courante (`orsec:create`), dans sa région et sur une opération qu'il voit.",
  })
  @ApiResponse({ status: 403, description: "Cette action revient à une autre fonction, ou à une autre région." })
  setDone(@Param("id") id: string, @Param("actionId") actionId: string, @Body() dto: PlanActionDoneDto, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.setDone(id, actionId, dto.done, this.reader(user)));
  }

  @Delete(":id")
  @ApiReturns("PlansRegisterView")
  @RequirePermission("plans:delete")
  @ApiOperation({ summary: "Retirer un plan (inscription en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): PlansRegisterView {
    return run(() => this.plans.remove(id, this.reader(user)));
  }

  private reader(user: AuthUser): PlansReader {
    return {
      canCreate: holds(user, "plans:create"),
      canEdit: holds(user, "plans:update"),
      canEnforce: holds(user, "plans:archive"),
      canCommand: holds(user, "orsec:update"),
      canDelete: holds(user, "plans:delete"),
      canRecord: holds(user, "orsec:create"),
      username: user.username,
      role: user.role,
      ...(user.scope?.region ? { region: user.scope.region } : {}),
      sees: this.incidents.reach(user),
    };
  }
}
