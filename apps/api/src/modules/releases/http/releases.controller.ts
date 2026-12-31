// ============================================================================
// IRIS — adaptateur HTTP des communiqués de presse (ADR 0055)
//
// Lire : `releases:view`, pour les opérations que le compte voit. `create` est
// à la Cellule communication (rédiger, envoyer, reprendre, diffuser), `update` à
// ceux qui relisent (vérifier, approuver, renvoyer). Lequel de ceux-là a la main
// dépend de l'opération et du moment : le service le dit, communiqué par communiqué.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { ReleaseForbiddenError, ReleasesService, type ReleasesBoardView, type ReleasesReader } from "@/modules/releases/application/releases.service";
import { ReleaseConflictError, ReleaseNotFoundError, ReleaseValidationError } from "@/modules/releases/domain/releases";
import { DropReleaseDto, EditReleaseDto, IssueReleaseDto, NewReleaseDto, ReadReleaseDto, ReturnReleaseDto } from "@/modules/releases/http/dto";
import { RELEASE_APPROVER, RELEASE_CHECKERS, RELEASE_WRITER } from "@/modules/releases/infrastructure/adapters";

const CONFLICT = { status: 409, description: "Le communiqué n'en est plus là, ou son texte a changé." } as const;
const FORBIDDEN = { status: 403, description: "Ce geste revient à un autre poste du circuit." } as const;

@ApiTags("releases")
@ApiBearerAuth()
@Controller("releases")
export class ReleasesController {
  constructor(
    private readonly releases: ReleasesService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("ReleasesBoardView")
  @RequirePermission("releases:view")
  @ApiOperation({ summary: "Les communiqués des opérations que ce compte voit, avec ce qu'il peut faire de chacun", description: "Un brouillon jamais envoyé n'est lu que par la Cellule communication." })
  board(@CurrentUser() user: AuthUser): ReleasesBoardView {
    return this.releases.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("ReleaseView", { status: 201 })
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Rédiger un communiqué, ou le rectificatif d'un communiqué diffusé", description: "Avec `send`, il part aussitôt." })
  @ApiResponse(FORBIDDEN)
  draft(@Body() dto: NewReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.draft(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Modifier un brouillon", description: "Avec `send`, il part aussitôt." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  edit(@Param("id") id: string, @Body() dto: EditReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.edit(id, dto, this.readerOf(user)));
  }

  @Post(":id/send")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Envoyer un brouillon : aux militaires si le texte en parle ou si la Cellule le demande, sinon au Wali" })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  send(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.send(id, this.readerOf(user)));
  }

  @Post(":id/check")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:update")
  @ApiOperation({ summary: "Vérifier pour les militaires : le texte part au Wali", description: "Le PC FAR de l'opération ; le COIA tant qu'aucun PC FAR n'est en place." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  check(@Param("id") id: string, @Body() dto: ReadReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.check(id, dto.version, this.readerOf(user)));
  }

  @Post(":id/approve")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:update")
  @ApiOperation({ summary: "Approuver : le Wali de la région" })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  approve(@Param("id") id: string, @Body() dto: ReadReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.approve(id, dto.version, this.readerOf(user)));
  }

  @Post(":id/return")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:update")
  @ApiOperation({ summary: "Renvoyer à la Cellule communication, avec ce qu'il faut changer" })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  sendBack(@Param("id") id: string, @Body() dto: ReturnReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.sendBack(id, dto.note, this.readerOf(user)));
  }

  @Post(":id/recall")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Reprendre un communiqué parti et non diffusé : il refera tout le chemin" })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  recall(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.recall(id, this.readerOf(user)));
  }

  @Post(":id/issue")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Dire qu'un communiqué approuvé est diffusé, et par où", description: "IRIS n'envoie rien à la presse : la Cellule communication le fait, puis le note ici." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  issue(@Param("id") id: string, @Body() dto: IssueReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.issue(id, dto.outlets, this.readerOf(user)));
  }

  @Post(":id/drop")
  @HttpCode(200)
  @ApiReturns("ReleaseView")
  @RequirePermission("releases:create")
  @ApiOperation({ summary: "Abandonner un brouillon ; il reste au registre" })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  drop(@Param("id") id: string, @Body() dto: DropReleaseDto, @CurrentUser() user: AuthUser) {
    return this.attempt(() => this.releases.drop(id, dto.note, this.readerOf(user)));
  }

  private attempt<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      if (e instanceof ReleaseValidationError) throw new BadRequestException(e.message);
      if (e instanceof ReleaseConflictError) throw new ConflictException(e.message);
      if (e instanceof ReleaseNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof ReleaseForbiddenError) throw new ForbiddenException(e.message);
      throw e;
    }
  }

  private readerOf(user: AuthUser): ReleasesReader {
    const reaches = incidentReach(user, this.domain, this.visibility);
    // Le Super Administrateur tient tous les postes du circuit.
    const is = (...roles: readonly string[]) => user.role === "superadmin" || roles.includes(user.role);
    return {
      user,
      civil: this.means.isCivil(user),
      reaches,
      writes: () => is(RELEASE_WRITER),
      checks: (_id, desk) => is(...(desk === "far" ? RELEASE_CHECKERS : ["coia"])),
      approves: () => is(RELEASE_APPROVER),
      incidentIds: this.domain.listIncidents().filter((i) => reaches(i.id)).map((i) => i.id),
    };
  }
}
