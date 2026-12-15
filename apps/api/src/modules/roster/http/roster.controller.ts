// ============================================================================
// IRIS — adaptateur HTTP de la liste nominative et du parc de véhicules
//
// Les routes portent l'identifiant de l'UNITÉ : le ScopeGuard cantonne un
// responsable à la sienne sans connaître la fiche, comme pour le parc
// d'équipement.
//
// Liste nominative : module `personnel` de la matrice. Lire : `personnel:view`
// (un Responsable Unité ne lit que celle de SON unité : ce sont des noms) ;
// inscrire : `personnel:create` ; modifier ou muter : `personnel:update` ;
// retirer : `personnel:archive`.
//
// Parc de véhicules : module `equipment`, comme le parc d'équipement de
// l'unité. Lire : `equipment:view` ; inscrire, modifier, réaffecter,
// retirer : `equipment:create`, `:update`, `:archive`, dans SON parc pour un
// Responsable Équipement.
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
import { RosterService, type MembersView, type RosterReader, type VehiclesView } from "@/modules/roster/application/roster.service";
import { RosterConflictError, RosterNotFoundError, RosterValidationError } from "@/modules/roster/domain/roster";
import { MemberChangeDto, NewMemberDto, NewVehicleDto, VehicleChangeDto } from "@/modules/roster/http/dto";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RosterValidationError) throw new BadRequestException(e.message);
    if (e instanceof RosterNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof RosterConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

const REGISTERS = {
  members: { module: "personnel", scope: "unit" },
  vehicles: { module: "equipment", scope: "equipment" },
} as const;

@ApiTags("roster")
@ApiBearerAuth()
@Controller("units/:unitId")
export class RosterController {
  constructor(private readonly roster: RosterService) {}

  /**
   * Ce que le compte peut faire sur CETTE unité : le droit de la matrice, et,
   * pour un responsable de cette nature, seulement s'il s'agit de la sienne.
   */
  private readerOf(user: AuthUser, unitId: string, register: keyof typeof REGISTERS): RosterReader {
    const { module, scope } = REGISTERS[register];
    const mine = responsibilityOfRole(user.role) !== scope || user.scope?.[scope] === unitId;
    return {
      username: user.username,
      canAdd: mine && holds(user, `${module}:create` as Permission),
      canEdit: mine && holds(user, `${module}:update` as Permission),
      canRemove: mine && holds(user, `${module}:archive` as Permission),
    };
  }

  // --- liste nominative ----------------------------------------------------------

  @Get("members")
  @ApiReturns("MembersView")
  @RequirePermission("personnel:view")
  @RequireScope("unit", "unitId")
  @ApiOperation({
    summary: "Liste nominative d'une unité (personnes, disponibilités, historique) — un Responsable Unité ne lit que la sienne",
  })
  members(@Param("unitId") unitId: string, @CurrentUser() user: AuthUser): MembersView {
    return run(() => this.roster.members(unitId, this.readerOf(user, unitId, "members")));
  }

  @Post("members")
  @HttpCode(201)
  @ApiReturns("MembersView", { status: 201 })
  @RequirePermission("personnel:create")
  @RequireScope("unit", "unitId")
  @ApiOperation({ summary: "Inscrire une personne dans la liste nominative d'une unité", description: "409 si le matricule figure déjà dans la station." })
  addMember(@Param("unitId") unitId: string, @Body() dto: NewMemberDto, @CurrentUser() user: AuthUser): MembersView {
    return run(() => this.roster.addMember(unitId, dto, this.readerOf(user, unitId, "members")));
  }

  @Patch("members/:memberId")
  @ApiReturns("MembersView")
  @RequirePermission("personnel:update")
  @RequireScope("unit", "unitId")
  @ApiOperation({
    summary: "Modifier une personne : ses champs, sa disponibilité, ou la muter dans une autre unité (`unitId`)",
    description: "Rend la liste de l'unité de la route. 404 si la personne n'est pas dans cette unité ou si l'unité de mutation est inconnue ; 409 si le matricule est pris.",
  })
  updateMember(
    @Param("unitId") unitId: string,
    @Param("memberId") memberId: string,
    @Body() dto: MemberChangeDto,
    @CurrentUser() user: AuthUser,
  ): MembersView {
    return run(() => this.roster.updateMember(unitId, memberId, dto, this.readerOf(user, unitId, "members")));
  }

  @Delete("members/:memberId")
  @ApiReturns("MembersView")
  @RequirePermission("personnel:archive")
  @RequireScope("unit", "unitId")
  @ApiOperation({ summary: "Retirer une personne de la liste nominative" })
  removeMember(@Param("unitId") unitId: string, @Param("memberId") memberId: string, @CurrentUser() user: AuthUser): MembersView {
    return run(() => this.roster.removeMember(unitId, memberId, this.readerOf(user, unitId, "members")));
  }

  // --- parc de véhicules -----------------------------------------------------------

  @Get("vehicles")
  @ApiReturns("VehiclesView")
  @RequirePermission("equipment:view")
  @ApiOperation({ summary: "Parc de véhicules d'une unité (immatriculations, états, historique)" })
  vehicles(@Param("unitId") unitId: string, @CurrentUser() user: AuthUser): VehiclesView {
    return run(() => this.roster.vehicles(unitId, this.readerOf(user, unitId, "vehicles")));
  }

  @Post("vehicles")
  @HttpCode(201)
  @ApiReturns("VehiclesView", { status: 201 })
  @RequirePermission("equipment:create")
  @RequireScope("equipment", "unitId")
  @ApiOperation({ summary: "Inscrire un véhicule dans le parc d'une unité — dans SON parc pour un Responsable Équipement", description: "409 si l'immatriculation figure déjà dans un parc." })
  @ApiResponse({ status: 403, description: "Responsable Équipement : ce n'est pas son parc, ou aucun parc ne lui est affecté." })
  addVehicle(@Param("unitId") unitId: string, @Body() dto: NewVehicleDto, @CurrentUser() user: AuthUser): VehiclesView {
    return run(() => this.roster.addVehicle(unitId, dto, this.readerOf(user, unitId, "vehicles")));
  }

  @Patch("vehicles/:vehicleId")
  @ApiReturns("VehiclesView")
  @RequirePermission("equipment:update")
  @RequireScope("equipment", "unitId")
  @ApiOperation({
    summary: "Modifier un véhicule : ses champs, son état, ou le réaffecter au parc d'une autre unité (`unitId`)",
    description: "Rend le parc de l'unité de la route. 404 si le véhicule n'est pas dans ce parc ou si l'unité de réaffectation est inconnue ; 409 si l'immatriculation est prise.",
  })
  updateVehicle(
    @Param("unitId") unitId: string,
    @Param("vehicleId") vehicleId: string,
    @Body() dto: VehicleChangeDto,
    @CurrentUser() user: AuthUser,
  ): VehiclesView {
    return run(() => this.roster.updateVehicle(unitId, vehicleId, dto, this.readerOf(user, unitId, "vehicles")));
  }

  @Delete("vehicles/:vehicleId")
  @ApiReturns("VehiclesView")
  @RequirePermission("equipment:archive")
  @RequireScope("equipment", "unitId")
  @ApiOperation({ summary: "Retirer un véhicule du parc" })
  removeVehicle(@Param("unitId") unitId: string, @Param("vehicleId") vehicleId: string, @CurrentUser() user: AuthUser): VehiclesView {
    return run(() => this.roster.removeVehicle(unitId, vehicleId, this.readerOf(user, unitId, "vehicles")));
  }
}
