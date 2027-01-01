// ============================================================================
// IRIS — adaptateur HTTP des croquis de la carte (ADR 0088)
//
// Lire : `sketches:view`. Dessiner : `sketches:create`. Reprendre, effacer :
// `sketches:update`, et seulement les siens ; le service le dit, croquis par
// croquis.
// ============================================================================

import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { SketchForbiddenError, SketchesService, type SketchesBoardView, type SketchesReader } from "@/modules/sketches/application/sketches.service";
import { SketchNotFoundError, SketchValidationError } from "@/modules/sketches/domain/sketches";
import { EditSketchDto, NewSketchDto } from "@/modules/sketches/http/dto";
import type { Role } from "@/shared/permissions";

const FORBIDDEN = { status: 403, description: "Ce croquis est celui d'un autre." } as const;

/** Ceux qui conduisent une opération, et tiennent sa carte propre. */
const LEADS: readonly Role[] = ["coia", "far_chef", "far_operations", "pct_chef", "pct_operations", "pco_operations"];

@ApiTags("sketches")
@ApiBearerAuth()
@Controller("sketches")
export class SketchesController {
  constructor(
    private readonly sketches: SketchesService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("SketchesBoardView")
  @RequirePermission("sketches:view")
  @ApiOperation({ summary: "Les croquis que ce compte voit sur la carte", description: "Les siens, ceux de son côté et ceux qu'on montre à tous. Ceux d'une opération close n'y sont plus." })
  board(@CurrentUser() user: AuthUser): SketchesBoardView {
    return this.sketches.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("SketchView", { status: 201 })
  @RequirePermission("sketches:create")
  @ApiOperation({ summary: "Dessiner un point, un trait, une flèche, une zone, un cercle ou un texte" })
  draw(@Body() dto: NewSketchDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.sketches.draw(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("SketchView")
  @RequirePermission("sketches:update")
  @ApiOperation({ summary: "Reprendre un croquis : sa forme, son nom, sa couleur, qui le lit", description: "La forme se donne en entier. Un texte vide efface le nom, la remarque ou l'opération." })
  @ApiResponse(FORBIDDEN)
  edit(@Param("id") id: string, @Body() dto: EditSketchDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.sketches.edit(id, dto, this.readerOf(user)));
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermission("sketches:update")
  @ApiOperation({ summary: "Effacer un croquis", description: "Le sien ; le chef de PC efface aussi ceux de son côté sur son opération." })
  @ApiResponse({ status: 204 })
  @ApiResponse(FORBIDDEN)
  erase(@Param("id") id: string, @CurrentUser() user: AuthUser): void {
    this.attempt(() => this.sketches.erase(id, this.readerOf(user)));
  }

  private attempt<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      if (e instanceof SketchValidationError) throw new BadRequestException(e.message);
      if (e instanceof SketchNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof SketchForbiddenError) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): SketchesReader {
    const means = this.means.readerOf(user);
    return {
      username: user.username,
      role: user.role,
      side: means.civil ? "civil" : "military",
      all: user.role === "superadmin",
      leads: LEADS.includes(user.role as Role),
      draws: user.role === "superadmin" || user.permissions.includes("sketches:create"),
      reaches: incidentReach(user, this.domain, this.visibility),
      mask: means.mask,
    };
  }
}
