// ============================================================================
// IRIS — adaptateur HTTP du registre des scénarios (ADR 0100)
//
// Lire, et poser une épreuve des moyens hors de toute fiche (ADR 0106) :
// `scenarios:view`. Inscrire, modifier, calculer, conclure :
// `scenarios:create`. Archiver et rouvrir : `scenarios:update`. Retirer :
// `scenarios:delete` (le seul Super Administrateur). Un compte de région ne
// joue que sa région. L'auteur est le compte de la session, l'heure celle du
// serveur ; les écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { ScenarioForbiddenError, ScenariosService, type ScenariosReader, type ScenariosRegisterView } from "@/modules/simulations/application/scenarios.service";
import { ScenarioNotFoundError, ScenarioStateError, ScenarioValidationError } from "@/modules/simulations/domain/scenarios";
import type { TrialReport } from "@/modules/simulations/domain/trial";
import { ScenarioContentDto, ScenarioLessonDto, ScenarioLinkDto, ScenarioResultDto, ScenarioStatusDto, TrialQuery } from "@/modules/simulations/http/dto";
import type { Permission } from "@/shared/permissions";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ScenarioValidationError) throw new BadRequestException(e.message);
    if (e instanceof ScenarioForbiddenError) throw new ForbiddenException(e.message);
    if (e instanceof ScenarioNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof ScenarioStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("scenarios")
@ApiBearerAuth()
@Controller("scenarios")
export class ScenariosController {
  constructor(
    private readonly scenarios: ScenariosService,
    private readonly sight: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:view")
  @ApiOperation({ summary: "Registre des scénarios : le travail en cours d'abord, l'archive à la fin ; chacun avec son épreuve des moyens" })
  register(@CurrentUser() user: AuthUser): ScenariosRegisterView {
    return this.scenarios.view(this.reader(user));
  }

  @Get("trial")
  @ApiReturns("TrialReport")
  @ApiResponse({ status: 400, description: "Région inconnue, ou bilan hors bornes" })
  @RequirePermission("scenarios:view")
  @ApiOperation({
    summary: "Épreuve des moyens d'un bilan posé, hors de toute fiche : ce qu'une région aurait à fournir, où sont ses moyens, et quelles régions peuvent la renforcer",
    description:
      "Lecture seule : rien n'est gardé. Les moyens sont comptés dans l'état où ils se déclarent à l'instant de la lecture ; " +
      "le bilan est donc ce qui s'AJOUTERAIT à ce qu'ils portent déjà. Le compte ne lit que les moyens qu'il voit (ADR 0041).",
  })
  trial(@Query() query: TrialQuery, @CurrentUser() user: AuthUser): TrialReport {
    const { region, ...toll } = query;
    return run(() => this.scenarios.trial({ region, toll }, this.reader(user)));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("ScenariosRegisterView", { status: 201 })
  @RequirePermission("scenarios:create")
  @ApiOperation({ summary: "Inscrire un scénario (brouillon) — la province et la région se déduisent du point" })
  @ApiResponse({ status: 400, description: "Paramètre manquant pour cet aléa, ou bilan hors bornes." })
  create(@Body() dto: ScenarioContentDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.create(dto, this.reader(user)));
  }

  @Patch(":id")
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:create")
  @ApiOperation({
    summary: "Modifier l'hypothèse — changer l'aléa, le lieu ou les paramètres RETIRE le résultat",
    description: "Des chiffres tenus sous une autre hypothèse seraient un mensonge de fiche : le scénario redevient à calculer.",
  })
  edit(@Param("id") id: string, @Body() dto: ScenarioContentDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.edit(id, dto, this.reader(user)));
  }

  @Post(":id/result")
  @HttpCode(200)
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:create")
  @ApiOperation({
    summary: "Enregistrer le résultat d'un calcul — le scénario devient « calculé »",
    description: "Le front d'un feu et la lame d'une crue se calculent au poste, sur le relief : il apporte ses chiffres, avec le modèle qui les produit.",
  })
  record(@Param("id") id: string, @Body() dto: ScenarioResultDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.record(id, { ...dto, exposed: dto.exposed ?? null }, this.reader(user)));
  }

  @Post(":id/lesson")
  @HttpCode(200)
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:create")
  @ApiOperation({ summary: "Écrire la leçon — le scénario devient « exploité » ; 409 s'il n'a pas de résultat" })
  lesson(@Param("id") id: string, @Body() dto: ScenarioLessonDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.lesson(id, dto.text, this.reader(user)));
  }

  @Post(":id/link")
  @HttpCode(200)
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:create")
  @ApiOperation({ summary: "Relier ce que la leçon a fait écrire : un plan, un exercice" })
  link(@Param("id") id: string, @Body() dto: ScenarioLinkDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.link(id, dto, this.reader(user)));
  }

  @Post(":id/status")
  @HttpCode(200)
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:update")
  @ApiOperation({ summary: "Archiver un scénario, ou le rouvrir là où il en était — 409 si l'état se prend par un autre geste" })
  setStatus(@Param("id") id: string, @Body() dto: ScenarioStatusDto, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.setStatus(id, dto.status, this.reader(user)));
  }

  @Delete(":id")
  @ApiReturns("ScenariosRegisterView")
  @RequirePermission("scenarios:delete")
  @ApiOperation({ summary: "Retirer un scénario (inscription en double) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): ScenariosRegisterView {
    return run(() => this.scenarios.remove(id, this.reader(user)));
  }

  private reader(user: AuthUser): ScenariosReader {
    return {
      canWrite: holds(user, "scenarios:create"),
      canDelete: holds(user, "scenarios:delete"),
      username: user.username,
      ...(user.scope?.region ? { region: user.scope.region } : {}),
      means: {
        hospitals: holds(user, "hospinet:view"),
        shelters: holds(user, "shelters:view"),
        morgues: holds(user, "morgue:view"),
        units: holds(user, "teams:view"),
      },
      // Un compte civil ne lit rien des moyens militaires non partagés (ADR 0041).
      sight: this.sight.readerOf(user),
    };
  }
}
