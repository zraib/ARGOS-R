// ============================================================================
// IRIS — adaptateur HTTP des tracés de la carte (réponse 51, ADR 0057)
//
// Lire : `tracings:view`, pour les opérations que le compte voit. Tracer :
// `tracings:create`. Mettre en place, déplacer, lever, effacer :
// `tracings:update`, et seulement les tracés de son PC ; le service le dit,
// tracé par tracé.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { TracingForbiddenError, TracingsService, type TracingsBoardView, type TracingsReader } from "@/modules/tracings/application/tracings.service";
import { TracingConflictError, TracingNotFoundError, TracingValidationError } from "@/modules/tracings/domain/tracings";
import { EditTracingDto, LiftTracingDto, NewTracingDto } from "@/modules/tracings/http/dto";
import { DESK_OF } from "@/modules/tracings/infrastructure/adapters";
import type { Role } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";

const CONFLICT = { status: 409, description: "Le tracé n'en est plus là, ou son nom est déjà pris." } as const;
const FORBIDDEN = { status: 403, description: "Ce tracé appartient à un autre PC." } as const;

@ApiTags("tracings")
@ApiBearerAuth()
@Controller("tracings")
export class TracingsController {
  constructor(
    private readonly tracings: TracingsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("TracingsBoardView")
  @RequirePermission("tracings:view")
  @ApiOperation({ summary: "Les périmètres, barrages et itinéraires des opérations que ce compte voit", description: "Avec ce qu'il peut faire de chacun. Un responsable d'entité ne lit pas ce qui n'est que prévu." })
  board(@CurrentUser() user: AuthUser): TracingsBoardView {
    return this.tracings.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("TracingView", { status: 201 })
  @RequirePermission("tracings:create")
  @ApiOperation({ summary: "Tracer un périmètre, un barrage ou un itinéraire", description: "Prévu, ou déjà en place avec `active`." })
  @ApiResponse(CONFLICT)
  draw(@Body() dto: NewTracingDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.tracings.draw(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("TracingView")
  @RequirePermission("tracings:update")
  @ApiOperation({ summary: "Modifier un tracé, ou le déplacer", description: "La forme se donne en entier. Un texte vide efface la remarque ou l'unité." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  edit(@Param("id") id: string, @Body() dto: EditTracingDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.tracings.edit(id, dto, this.readerOf(user)));
  }

  @Post(":id/place")
  @HttpCode(200)
  @ApiReturns("TracingView")
  @RequirePermission("tracings:update")
  @ApiOperation({ summary: "Dire qu'un tracé prévu est en place sur le terrain", description: "Le PC qui l'a tracé, ou le PC tactique s'il vient du PC FAR." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  place(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.tracings.place(id, this.readerOf(user)));
  }

  @Post(":id/lift")
  @HttpCode(200)
  @ApiReturns("TracingView")
  @RequirePermission("tracings:update")
  @ApiOperation({ summary: "Lever un tracé en place", description: "Il quitte la carte et reste au registre, avec qui l'a levé." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  lift(@Param("id") id: string, @Body() dto: LiftTracingDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.tracings.lift(id, dto.note, this.readerOf(user)));
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermission("tracings:update")
  @ApiOperation({ summary: "Effacer un tracé seulement prévu" })
  @ApiResponse({ status: 204 })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  erase(@Param("id") id: string, @CurrentUser() user: AuthUser): void {
    this.attempt(() => this.tracings.erase(id, this.readerOf(user)));
  }

  private attempt<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      if (e instanceof TracingValidationError) throw new BadRequestException(e.message);
      if (e instanceof TracingConflictError) throw new ConflictException(e.message);
      if (e instanceof TracingNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof TracingForbiddenError) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): TracingsReader {
    const reaches = incidentReach(user, this.domain, this.visibility);
    const means = this.means.readerOf(user);
    // Le Super Administrateur trace au nom du PC FAR, et agit sur tous les tracés.
    const all = user.role === "superadmin";
    return {
      user,
      desk: all ? "far" : DESK_OF[user.role as Role],
      all,
      plans: !responsibilityOfRole(user.role),
      reaches,
      seesUnit: (id) => means.sees("unit", id),
      mask: means.mask,
      incidentIds: this.domain.listIncidents().filter((i) => reaches(i.id)).map((i) => i.id),
    };
  }
}
