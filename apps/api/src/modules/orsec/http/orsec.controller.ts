// ============================================================================
// IRIS — adaptateur HTTP du tableau ORSEC
//
// Lire : `orsec:view`. Consigner une décision : `orsec:create`. Déclencher ou
// lever le plan : `orsec:update`. Tenir l'organigramme et la permanence : les
// deux droits d'écriture ; l'état-major général déclenche sans les tenir.
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { OrsecService, type OrsecBoardView, type OrsecRights } from "@/modules/orsec/application/orsec.service";
import { OrsecStateError, OrsecValidationError } from "@/modules/orsec/domain/orsec";
import { ActivationDto, DecisionDto, PostsDto } from "@/modules/orsec/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

function rightsOf(user: AuthUser): OrsecRights {
  return { canRecord: holds(user, "orsec:create"), canManage: holds(user, "orsec:update") };
}

/** L'organisation se tient par ceux qui consignent ET déclenchent. */
function organise(user: AuthUser): OrsecRights {
  const rights = rightsOf(user);
  if (!rights.canRecord) throw new ForbiddenException("Tenir l'organigramme et la permanence revient à la direction du plan.");
  return rights;
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof OrsecValidationError) throw new BadRequestException(e.message);
    if (e instanceof OrsecStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("orsec")
@ApiBearerAuth()
@Controller("orsec")
export class OrsecController {
  constructor(
    private readonly orsec: OrsecService,
    private readonly means: MeansViewService,
  ) {}

  /** La main courante sans les lignes qui citent un moyen militaire que le lecteur, civil, ne voit pas (ADR 0041). */
  private read(board: OrsecBoardView, user: AuthUser): OrsecBoardView {
    const means = this.means.readerOf(user);
    if (!means.civil) return board;
    const journal = board.journal.filter((e) => !means.cites(e.text));
    return { ...board, journal, journalTotal: board.journalTotal - (board.journal.length - journal.length) };
  }

  @Get()
  @ApiReturns("OrsecBoardView")
  @RequirePermission("orsec:view")
  @ApiOperation({ summary: "Tableau ORSEC : activation du plan, organisation, permanence, main courante" })
  board(@CurrentUser() user: AuthUser): OrsecBoardView {
    return this.read(this.orsec.view(rightsOf(user)), user);
  }

  @Post("activation")
  @HttpCode(200)
  @ApiReturns("OrsecBoardView")
  @RequirePermission("orsec:update")
  @ApiOperation({ summary: "Déclencher ou lever le plan ORSEC (inscrit dans la main courante) — 409 si l'état est déjà celui demandé" })
  activation(@Body() dto: ActivationDto, @CurrentUser() user: AuthUser): OrsecBoardView {
    return this.read(run(() => this.orsec.setActive(dto.active, user.username, rightsOf(user))), user);
  }

  @Put("organisation")
  @ApiReturns("OrsecBoardView")
  @RequirePermission("orsec:update")
  @ApiOperation({ summary: "Remplacer l'organigramme du commandement (liste complète)" })
  organisation(@Body() dto: PostsDto, @CurrentUser() user: AuthUser): OrsecBoardView {
    return this.read(run(() => this.orsec.setOrganisation(dto.posts, organise(user))), user);
  }

  @Put("duty")
  @ApiReturns("OrsecBoardView")
  @RequirePermission("orsec:update")
  @ApiOperation({ summary: "Remplacer la liste des officiers de permanence (liste complète)" })
  duty(@Body() dto: PostsDto, @CurrentUser() user: AuthUser): OrsecBoardView {
    return this.read(run(() => this.orsec.setDuty(dto.posts, organise(user))), user);
  }

  @Post("decisions")
  @HttpCode(201)
  @ApiReturns("OrsecBoardView", { status: 201 })
  @RequirePermission("orsec:create")
  @ApiOperation({ summary: "Consigner une décision dans la main courante (ajout seul : ni modification ni suppression)" })
  decision(@Body() dto: DecisionDto, @CurrentUser() user: AuthUser): OrsecBoardView {
    return this.read(run(() => this.orsec.record(dto.text, user.username, rightsOf(user))), user);
  }
}
