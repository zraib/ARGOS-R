// ============================================================================
// IRIS — adaptateur HTTP des hôpitaux de campagne
//
// Module `hospinet` de la matrice, comme les établissements et leurs
// services. Lire : `hospinet:view` (le réseau ouvert, et les hôpitaux de
// campagne d'un établissement, repliés compris). Déployer : `hospinet:create` ;
// modifier, déclarer l'occupation, replier, rouvrir : `hospinet:update` ;
// retirer une fiche saisie par erreur : `hospinet:archive`.
//
// Les routes d'écriture portent l'identifiant de l'ÉTABLISSEMENT : le
// ScopeGuard cantonne un Responsable Hôpital au sien sans lire la fiche,
// comme pour les services de soins.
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
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import {
  FieldHospitalsService,
  type FieldBoardView,
  type FieldHospital,
  type FieldReader,
} from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldConflictError, FieldNotFoundError, FieldValidationError } from "@/modules/field-hospitals/domain/field-hospital";
import { FieldHospitalChangeDto, NewFieldHospitalDto } from "@/modules/field-hospitals/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof FieldValidationError) throw new BadRequestException(e.message);
    if (e instanceof FieldNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof FieldConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("field-hospitals")
@ApiBearerAuth()
@Controller()
export class FieldHospitalsController {
  constructor(private readonly fields: FieldHospitalsService) {}

  /**
   * Ce que le compte peut faire sur CET établissement : le droit de la
   * matrice, et, pour un Responsable Hôpital, seulement s'il s'agit du sien.
   */
  private readerOf(user: AuthUser, hid: string): FieldReader {
    const mine = responsibilityOfRole(user.role) !== "hospital" || user.scope?.hospital === hid;
    return {
      username: user.username,
      canDeploy: mine && holds(user, "hospinet:create"),
      canEdit: mine && holds(user, "hospinet:update"),
      canRemove: mine && holds(user, "hospinet:archive"),
    };
  }

  @Get("field-hospitals")
  @ApiReturns("FieldHospital", { array: true })
  @RequirePermission("hospinet:view")
  @ApiOperation({
    summary: "Hôpitaux de campagne ouverts de la station (opérationnels ou en montée en puissance), par nom",
    description: "Les repliés ne figurent pas ici : ils restent sur la fiche de leur établissement.",
  })
  network(): FieldHospital[] {
    return this.fields.network();
  }

  @Get("hospitals/:id/field-hospitals")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Hôpitaux de campagne d'un établissement, repliés compris, avec leur historique et ce que le compte peut y faire" })
  board(@Param("id") id: string, @CurrentUser() user: AuthUser): FieldBoardView {
    return run(() => this.fields.board(id, this.readerOf(user, id)));
  }

  @Post("hospitals/:id/field-hospitals")
  @HttpCode(201)
  @ApiReturns("FieldBoardView", { status: 201 })
  @RequirePermission("hospinet:create")
  @RequireScope("hospital")
  @ApiOperation({
    summary: "Déployer un hôpital de campagne rattaché à un établissement — le sien pour un Responsable Hôpital",
    description: "409 si le nom est déjà porté par un hôpital de campagne de la station.",
  })
  @ApiResponse({ status: 403, description: "Responsable Hôpital : ce n'est pas son établissement, ou aucun ne lui est affecté." })
  deploy(@Param("id") id: string, @Body() dto: NewFieldHospitalDto, @CurrentUser() user: AuthUser): FieldBoardView {
    return run(() => this.fields.deploy(id, dto, this.readerOf(user, id)));
  }

  @Patch("hospitals/:id/field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({
    summary: "Modifier un hôpital de campagne : ses champs, son occupation, ou son état (replier, rouvrir)",
    description:
      "404 s'il n'est pas rattaché à cet établissement ; 409 s'il est replié (seule la réouverture passe), si le nom est pris, ou s'il reste des patients au repli ; 400 si l'occupation dépasse la capacité.",
  })
  update(
    @Param("id") id: string,
    @Param("fid") fid: string,
    @Body() dto: FieldHospitalChangeDto,
    @CurrentUser() user: AuthUser,
  ): FieldBoardView {
    return run(() => this.fields.update(id, fid, dto, this.readerOf(user, id)));
  }

  @Delete("hospitals/:id/field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:archive")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Retirer la fiche d'un hôpital de campagne saisie par erreur (un repli se fait par l'état)" })
  remove(@Param("id") id: string, @Param("fid") fid: string, @CurrentUser() user: AuthUser): FieldBoardView {
    return run(() => this.fields.remove(id, fid, this.readerOf(user, id)));
  }
}
