// ============================================================================
// IRIS — adaptateur HTTP de la recherche d'un proche
//
// Tenue par l'équipe chargée des Actions sociales : la Cellule opérations du PC
// tactique, pour les opérations où elle est déployée. Le chef du PC tactique et
// l'Administrateur lisent. Tous lisent déjà les noms des blessés et des morts.
// ============================================================================

import { Body, Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { RelativesService, type RelativesBoardView, type RelativesReader } from "@/modules/families/application/relatives.service";
import type { Hit } from "@/modules/families/domain/relatives";
import { CloseRelativeRequestDto, FamilyCallDto, NewRelativeRequestDto, ReviseRelativeRequestDto, SoughtDto, TraceVerdictDto } from "@/modules/families/http/dto";
import { run } from "@/modules/families/http/errors";

@ApiTags("relatives")
@ApiBearerAuth()
@Controller("relatives")
export class RelativesController {
  constructor(
    private readonly relatives: RelativesService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  private readerOf(user: AuthUser): RelativesReader {
    const reaches = incidentReach(user, this.domain, this.visibility);
    const holds = (p: "relatives:create" | "relatives:update") => user.permissions === "*" || user.permissions.includes(p);
    return {
      username: user.username,
      canKeep: holds("relatives:update"),
      opensFor: holds("relatives:create") ? this.domain.listIncidents().filter((i) => i.st !== "closed" && !i.archived && reaches(i.id)).map((i) => i.id) : [],
      reaches,
    };
  }

  @Get()
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:view")
  @ApiOperation({
    summary: "Les familles qui cherchent quelqu'un, et ce que les registres proposent",
    description: "Pour chaque demande ouverte, `hits` : les familles des abris, les blessés, les disparus et les corps dont le nom ressemble. `match.conclusive` dit si l'on sait ce que la personne est devenue.",
  })
  board(@CurrentUser() user: AuthUser): RelativesBoardView {
    return this.relatives.view(this.readerOf(user));
  }

  @Post("search")
  @HttpCode(200)
  @ApiReturns("TraceHit", { array: true })
  @RequirePermission("relatives:create")
  @ApiOperation({ summary: "Chercher sans rien inscrire (audité) : le nom part dans le corps de la requête, jamais dans l'adresse" })
  search(@Body() dto: SoughtDto): Hit[] {
    return run(() => this.relatives.preview(dto));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("RelativesBoardView", { status: 201 })
  @RequirePermission("relatives:create")
  @ApiOperation({ summary: "Inscrire la demande d'une famille : qui appelle, qui elle cherche" })
  ask(@Body() dto: NewRelativeRequestDto, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => this.relatives.ask(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:update")
  @ApiOperation({ summary: "Corriger qui rappeler ou qui l'on cherche ; la recherche repart" })
  revise(@Param("id") id: string, @Body() dto: ReviseRelativeRequestDto, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => this.relatives.revise(id, dto, this.readerOf(user)));
  }

  @Post(":id/verdict")
  @HttpCode(200)
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:update")
  @ApiOperation({ summary: "Dire si une trace proposée est la personne cherchée" })
  verdict(@Param("id") id: string, @Body() dto: TraceVerdictDto, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => (dto.same ? this.relatives.recognise(id, dto.key, this.readerOf(user)) : this.relatives.dismiss(id, dto.key, this.readerOf(user))));
  }

  @Post(":id/call")
  @HttpCode(200)
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:update")
  @ApiOperation({
    summary: "Noter un appel à la famille",
    description: "Jointe, la famille est informée et la demande se ferme. Pour une disparue, ou un mort dont l'identité n'est pas signée, l'appel est noté et la demande reste ouverte.",
  })
  call(@Param("id") id: string, @Body() dto: FamilyCallDto, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => this.relatives.call(id, dto, this.readerOf(user)));
  }

  @Post(":id/close")
  @HttpCode(200)
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:update")
  @ApiOperation({ summary: "Fermer sans rappel : la famille l'a retrouvée, elle renonce, ou c'était une erreur" })
  close(@Param("id") id: string, @Body() dto: CloseRelativeRequestDto, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => this.relatives.close(id, dto, this.readerOf(user)));
  }

  @Post(":id/reopen")
  @HttpCode(200)
  @ApiReturns("RelativesBoardView")
  @RequirePermission("relatives:update")
  @ApiOperation({ summary: "Rouvrir une demande fermée" })
  reopen(@Param("id") id: string, @CurrentUser() user: AuthUser): RelativesBoardView {
    return run(() => this.relatives.reopen(id, this.readerOf(user)));
  }
}
