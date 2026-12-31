// ============================================================================
// IRIS — adaptateur HTTP des exercices (réponse 83, ADR 0060)
//
// Lire le registre et entrer dans l'exercice ouvert : tout compte
// (`exercises:view`). Ouvrir : `exercises:create`. Fermer, rouvrir, effacer :
// `exercises:update`. Ce qui se passe DANS l'exercice ne passe pas par ici :
// voir infrastructure/world.proxy.ts.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, ServiceUnavailableException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { ExercisesService, type ExercisePass, type ExercisesBoardView, type ExerciseView } from "@/modules/exercises/application/exercises.service";
import { ExerciseConflictError, ExerciseNotFoundError, ExerciseValidationError, type ExerciseActor } from "@/modules/exercises/domain/exercise";
import { CloseExerciseDto, NewExerciseDto } from "@/modules/exercises/http/dto";
import { ExerciseWorldError } from "@/modules/exercises/ports/exercises.ports";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";

const CONFLICT = { status: 409, description: "Un autre exercice est ouvert, ou celui-ci n'en est plus là." } as const;
const DOWN = { status: 503, description: "L'exercice n'a pas démarré." } as const;

@ApiTags("exercises")
@ApiBearerAuth()
@Controller("exercises")
export class ExercisesController {
  constructor(
    private readonly exercises: ExercisesService,
    private readonly users: UsersService,
  ) {}

  @Get()
  @ApiReturns("ExercisesBoardView")
  @RequirePermission("exercises:view")
  @ApiOperation({ summary: "Les exercices de la station, et celui qui est ouvert" })
  board(@CurrentUser() user: AuthUser): ExercisesBoardView {
    return this.exercises.board(user.permissions === "*" || user.permissions.includes("exercises:create"));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("ExerciseView", { status: 201 })
  @RequirePermission("exercises:create")
  @ApiOperation({ summary: "Ouvrir un exercice", description: "Un seul à la fois. Tous les comptes en sont prévenus." })
  @ApiResponse(CONFLICT)
  @ApiResponse(DOWN)
  open(@Body() dto: NewExerciseDto, @CurrentUser() user: AuthUser): Promise<ExerciseView> {
    return this.attempt(() => this.exercises.open(dto, this.actor(user)));
  }

  @Post(":id/enter")
  @HttpCode(200)
  @ApiReturns("ExercisePass")
  @RequirePermission("exercises:view")
  @ApiOperation({ summary: "Entrer dans l'exercice ouvert, avec son rôle du moment", description: "Rend un jeton qui ne vaut que sous `/api/exercise-world`, où l'on retrouve toutes les routes de l'API." })
  @ApiResponse(CONFLICT)
  @ApiResponse(DOWN)
  enter(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<ExercisePass> {
    return this.attempt(() => this.exercises.enter(id, { username: user.username, role: user.role, entity: this.entityOf(user) }));
  }

  @Post(":id/close")
  @HttpCode(200)
  @ApiReturns("ExerciseView")
  @RequirePermission("exercises:update")
  @ApiOperation({ summary: "Fermer l'exercice, avec ce qu'on en retient", description: "Ceux qui y étaient reviennent au réel. Ce qui s'y est passé reste, et se rouvre." })
  @ApiResponse(CONFLICT)
  close(@Param("id") id: string, @Body() dto: CloseExerciseDto, @CurrentUser() user: AuthUser): Promise<ExerciseView> {
    return this.attempt(() => this.exercises.close(id, dto.lesson, this.actor(user)));
  }

  @Post(":id/reopen")
  @HttpCode(200)
  @ApiReturns("ExerciseView")
  @RequirePermission("exercises:update")
  @ApiOperation({ summary: "Rouvrir un exercice là où il s'était arrêté" })
  @ApiResponse(CONFLICT)
  @ApiResponse(DOWN)
  reopen(@Param("id") id: string): Promise<ExerciseView> {
    return this.attempt(() => this.exercises.reopen(id));
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermission("exercises:update")
  @ApiOperation({ summary: "Effacer un exercice fermé, avec tout ce qui s'y est passé" })
  @ApiResponse({ status: 204 })
  @ApiResponse(CONFLICT)
  async erase(@Param("id") id: string): Promise<void> {
    await this.attempt(async () => this.exercises.erase(id));
  }

  private actor(user: AuthUser): ExerciseActor {
    return { username: user.username, role: user.role, name: accountName(this.users, user.username) };
  }

  /** Un compte qui tient deux entités entre avec celle qu'il a sous les yeux (ADR 0058). */
  private entityOf(user: AuthUser): string | undefined {
    const held = this.users.chargesOf(user.username).filter((c) => c.role === user.role);
    return held.length > 1 ? held.find((c) => Object.values(user.scope ?? {}).includes(c.id))?.id : undefined;
  }

  private async attempt<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (e instanceof ExerciseValidationError) throw new BadRequestException(e.message);
      if (e instanceof ExerciseNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof ExerciseConflictError) throw new ConflictException(e.message);
      if (e instanceof ExerciseWorldError) throw new ServiceUnavailableException(e.message);
      throw e;
    }
  }
}
