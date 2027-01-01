// ============================================================================
// IRIS — adaptateur HTTP des formulaires ICS
//
// Lire : `ics:view`. Ouvrir un formulaire : `ics:create`. Modifier sa période
// et ses rubriques, le faire changer d'état : `ics:update`. Retirer un
// formulaire : `ics:delete` (le seul Super Administrateur).
//
// Double garde, comme le tableau de bord d'un incident : la permission dit si
// le rôle lit des formulaires ICS, la doctrine de visibilité dit LESQUELS — ceux
// des incidents que le compte voit. Hors de sa portée, un formulaire ou un
// incident est « introuvable » (404), jamais « interdit » : la réponse ne lui
// apprend pas qu'il existe.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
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
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { IcsService, type IcsBoardView, type IcsReader } from "@/modules/ics/application/ics.service";
import { IcsNotFoundError, IcsStateError, IcsValidationError } from "@/modules/ics/domain/ics";
import { IcsContentDto, IcsStatusDto, NewIcsFormDto } from "@/modules/ics/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof IcsValidationError) throw new BadRequestException(e.message);
    if (e instanceof IcsNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof IcsStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("ics")
@ApiBearerAuth()
@Controller("ics")
export class IcsController {
  constructor(
    private readonly ics: IcsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : ses droits ici, et les incidents qu'il voit (portée relue à chaque requête). */
  private readerOf(user: AuthUser): IcsReader {
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
    const seen = new Map<string, boolean>();
    return {
      cites: this.means.readerOf(user).cites,
      username: user.username,
      rights: {
        canCreate: holds(user, "ics:create"),
        canEdit: holds(user, "ics:update"),
        canDelete: holds(user, "ics:delete"),
      },
      sees: (incidentId) => {
        let ok = seen.get(incidentId);
        if (ok === undefined) {
          const inc = this.domain.findIncident(incidentId);
          ok = inc !== undefined && this.visibility.canSeeIncident(inc, scope, (x) => this.domain.entitiesOnIncident(x));
          seen.set(incidentId, ok);
        }
        return ok;
      },
    };
  }

  @Get()
  @ApiReturns("IcsBoardView")
  @RequirePermission("ics:view")
  @ApiOperation({ summary: "Formulaires ICS des incidents que le compte voit, le dernier modifié d'abord" })
  board(@CurrentUser() user: AuthUser): IcsBoardView {
    return this.ics.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("IcsBoardView", { status: 201 })
  @RequirePermission("ics:create")
  @ApiOperation({ summary: "Ouvrir un formulaire ICS pour un incident visible (en brouillon) — 404 si l'incident est inconnu ou hors de portée" })
  create(@Body() dto: NewIcsFormDto, @CurrentUser() user: AuthUser): IcsBoardView {
    return run(() => this.ics.create(dto, this.readerOf(user)));
  }

  @Patch(":id")
  @ApiReturns("IcsBoardView")
  @RequirePermission("ics:update")
  @ApiOperation({ summary: "Modifier la période et des rubriques d'un formulaire en brouillon ou en révision — 409 s'il est approuvé" })
  edit(@Param("id") id: string, @Body() dto: IcsContentDto, @CurrentUser() user: AuthUser): IcsBoardView {
    return run(() => this.ics.edit(id, dto, this.readerOf(user)));
  }

  @Post(":id/status")
  @HttpCode(200)
  @ApiReturns("IcsBoardView")
  @RequirePermission("ics:update")
  @ApiOperation({ summary: "Faire changer un formulaire d'état (soumettre, approuver, renvoyer, rouvrir) — 409 si le passage n'est pas permis, ou si le compte approuve ce qu'il a soumis" })
  setStatus(@Param("id") id: string, @Body() dto: IcsStatusDto, @CurrentUser() user: AuthUser): IcsBoardView {
    return run(() => this.ics.setStatus(id, dto.status, this.readerOf(user), dto.note));
  }

  @Delete(":id")
  @ApiReturns("IcsBoardView")
  @RequirePermission("ics:delete")
  @ApiOperation({ summary: "Retirer un formulaire (ouvert en double ou par erreur) — Super Administrateur seulement" })
  remove(@Param("id") id: string, @CurrentUser() user: AuthUser): IcsBoardView {
    return run(() => this.ics.remove(id, this.readerOf(user)));
  }
}
