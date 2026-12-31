// ============================================================================
// IRIS — adaptateur HTTP de la liste nominative et du parc de véhicules
//
// Une même forme de routes pour les quatre natures d'entité (ADR 0032) :
//   /units/:holderId/members|vehicles      unités
//   /hospitals/:holderId/members|vehicles  hôpitaux
//   /shelters/:holderId/members|vehicles   abris
//   /morgues/:holderId/members|vehicles    sites mortuaires
// Les routes portent l'identifiant de l'ENTITÉ : le ScopeGuard cantonne un
// responsable à la sienne sans connaître la fiche.
//
// Les droits suivent le module de l'entité dans la matrice :
//   - unité : liste nominative au module `personnel` (un Responsable Unité ne
//     lit que celle de SON unité : ce sont des noms) ; véhicules au module
//     `equipment`, comme le parc d'équipement (le Responsable Équipement écrit
//     dans SON parc) ;
//   - hôpital : `hospinet` (le Responsable Hôpital tient SON établissement) ;
//   - abri : `shelters` (le Responsable Abri, SON abri) ;
//   - site mortuaire : `morgue` (le Responsable Morgue, SON site).
// Lire : `:view` ; inscrire : `:create` ; modifier, muter : `:update` ;
// retirer : `:archive`.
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
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  type Type,
} from "@nestjs/common";
import { ApiBearerAuth, ApiExtension, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Feature, Permission } from "@/shared/permissions";
import { responsibilityOfRole, type ResponsibilityKind } from "@/shared/responsibilities";
import { RosterService, type MembersView, type RosterReader, type VehiclesView } from "@/modules/roster/application/roster.service";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { RosterConflictError, RosterNotFoundError, RosterValidationError, type HolderKind } from "@/modules/roster/domain/roster";
import { MemberChangeDto, NewMemberDto, NewVehicleDto, VehicleChangeDto } from "@/modules/roster/http/dto";

export function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
export function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RosterValidationError) throw new BadRequestException(e.message);
    if (e instanceof RosterNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof RosterConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

/** Un registre d'une nature d'entité : le module de la matrice qui le garde et la portée d'un responsable. */
interface Register {
  module: Feature;
  scope: ResponsibilityKind;
  /**
   * Le droit qu'il faut pour y inscrire une fiche ; à défaut, celui de créer.
   * Dans un hôpital de campagne, c'est celui de le tenir : créer dans ce
   * module, c'est en déployer un autre.
   */
  adds?: "update";
}

interface HolderDef {
  kind: HolderKind;
  /** Segment de route de l'entité. */
  path: string;
  /** Nom du contrôleur (identifiants d'opération du contrat). */
  name: string;
  /** Libellé dans la documentation. */
  label: string;
  members: Register;
  vehicles: Register;
}

export const HOLDER_DEFS: readonly HolderDef[] = [
  { kind: "unit", path: "units", name: "UnitRosterController", label: "d'une unité", members: { module: "personnel", scope: "unit" }, vehicles: { module: "equipment", scope: "equipment" } },
  { kind: "hospital", path: "hospitals", name: "HospitalRosterController", label: "d'un hôpital", members: { module: "hospinet", scope: "hospital" }, vehicles: { module: "hospinet", scope: "hospital" } },
  {
    kind: "field_hospital", path: "field-hospitals", name: "FieldHospitalRosterController", label: "d'un hôpital de campagne",
    members: { module: "hospinet", scope: "field_hospital", adds: "update" }, vehicles: { module: "hospinet", scope: "field_hospital", adds: "update" },
  },
  { kind: "shelter", path: "shelters", name: "ShelterRosterController", label: "d'un abri", members: { module: "shelters", scope: "shelter" }, vehicles: { module: "shelters", scope: "shelter" } },
  { kind: "morgue", path: "morgues", name: "MorgueRosterController", label: "d'un site mortuaire", members: { module: "morgue", scope: "morgue" }, vehicles: { module: "morgue", scope: "morgue" } },
];

const perm = (r: Register, action: "view" | "create" | "update" | "archive") =>
  `${r.module}:${action === "create" ? r.adds ?? "create" : action}` as Permission;

/** Retirer une fiche : l'administration partout, un responsable dans SA liste seulement. */
const REMOVE_REFUSED = "Retirer une fiche revient à l'administration, ou au responsable de l'entité.";

/**
 * Ce que le compte peut faire sur CETTE entité : le droit de la matrice, et,
 * pour un responsable de cette nature, seulement s'il s'agit de la sienne.
 * `sees` : les incidents qu'il voit — l'engagement d'une fiche ailleurs se tait.
 */
export function readerOf(user: AuthUser, holderId: string, register: Register, sees?: (incidentId: string) => boolean): RosterReader {
  const holder = responsibilityOfRole(user.role) === register.scope;
  const mine = !holder || user.scope?.[register.scope] === holderId;
  return {
    username: user.username,
    ...(sees ? { sees } : {}),
    canAdd: mine && holds(user, perm(register, "create")),
    canEdit: mine && holds(user, perm(register, "update")),
    // Un responsable défait dans sa liste ce qu'il y a inscrit par erreur.
    canRemove: mine && holds(user, perm(register, holder ? "update" : "archive")),
  };
}

/** Le contrôleur d'une nature d'entité : mêmes routes, droits de son module. */
function rosterController(def: HolderDef): Type<unknown> {
  const { kind, members: M, vehicles: V } = def;

  @ApiTags("roster")
  @ApiBearerAuth()
  @Controller(`${def.path}/:holderId`)
  class HolderRosterController {
    constructor(
      readonly roster: RosterService,
      readonly domain: DomainService,
      readonly visibility: VisibilityService,
      readonly means: MeansViewService,
    ) {}

    /** Le lecteur de cette requête, avec la portée de ses incidents. */
    reader(user: AuthUser, holderId: string, register: Register): RosterReader {
      const mine = readerOf(user, holderId, register, incidentReach(user, this.domain, this.visibility));
      // Chaque côté tient ses fiches (ADR 0044) : l'autre se lit, sans se modifier.
      const own = this.means.maintains(user, this.means.sideOf(kind, holderId)) && (kind !== "field_hospital" || this.means.keepsField(user, holderId));
      return {
        ...mine,
        canAdd: mine.canAdd && own,
        canEdit: mine.canEdit && own,
        canRemove: mine.canRemove && own,
        seesHolder: this.means.readerOf(user).sees,
      };
    }

    /** Qui écrit dans cette liste la tient ; une mutation ne fait pas passer une fiche de l'autre côté. */
    writer(user: AuthUser, holderId: string, register: Register, to?: string): RosterReader {
      this.means.assertMaintains(user, kind, holderId);
      if (kind === "field_hospital") this.means.assertKeepsField(user, holderId);
      if (to) this.means.assertMaintains(user, kind, to);
      return this.reader(user, holderId, register);
    }

    remover(user: AuthUser, holderId: string, register: Register): RosterReader {
      const reader = this.writer(user, holderId, register);
      if (!reader.canRemove) throw new ForbiddenException(REMOVE_REFUSED);
      return reader;
    }

    // --- liste nominative ----------------------------------------------------------

    @Get("members")
    @ApiReturns("MembersView")
    @RequirePermission(perm(M, "view"))
    @ApiExtension("x-permission", perm(M, "view"))
    @RequireScope(M.scope, "holderId")
    @ApiOperation({ summary: `Liste nominative ${def.label} (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne` })
    members(@Param("holderId") holderId: string, @CurrentUser() user: AuthUser): MembersView {
      return run(() => this.roster.members(kind, holderId, this.reader(user, holderId, M)));
    }

    @Post("members")
    @HttpCode(201)
    @ApiReturns("MembersView", { status: 201 })
    @RequirePermission(perm(M, "create"))
    @ApiExtension("x-permission", perm(M, "create"))
    @RequireScope(M.scope, "holderId")
    @ApiOperation({ summary: `Inscrire une personne dans la liste nominative ${def.label}`, description: "409 si le matricule figure déjà dans la station." })
    addMember(@Param("holderId") holderId: string, @Body() dto: NewMemberDto, @CurrentUser() user: AuthUser): MembersView {
      return run(() => this.roster.addMember(kind, holderId, dto, this.writer(user, holderId, M)));
    }

    @Patch("members/:memberId")
    @ApiReturns("MembersView")
    @RequirePermission(perm(M, "update"))
    @ApiExtension("x-permission", perm(M, "update"))
    @RequireScope(M.scope, "holderId")
    @ApiOperation({
      summary: `Modifier une personne ${def.label} : ses champs, sa disponibilité, ou la muter dans une entité de même nature (\`holderId\`)`,
      description: "Rend la liste de l'entité de la route. 404 si la personne n'est pas dans cette entité ou si l'entité de mutation est inconnue ; 409 si le matricule est pris ou si la personne est engagée (disponibilité, mutation).",
    })
    updateMember(
      @Param("holderId") holderId: string,
      @Param("memberId") memberId: string,
      @Body() dto: MemberChangeDto,
      @CurrentUser() user: AuthUser,
    ): MembersView {
      return run(() => this.roster.updateMember(kind, holderId, memberId, dto, this.writer(user, holderId, M, dto.holderId)));
    }

    @Delete("members/:memberId")
    @ApiReturns("MembersView")
    @RequirePermission(perm(M, "update"))
    @ApiExtension("x-permission", perm(M, "update"))
    @RequireScope(M.scope, "holderId")
    @ApiOperation({ summary: `Retirer une personne de la liste nominative ${def.label}`, description: "Réservé à l'administration et au responsable de l'entité (403 sinon). 409 si la personne est engagée sur un incident." })
    removeMember(@Param("holderId") holderId: string, @Param("memberId") memberId: string, @CurrentUser() user: AuthUser): MembersView {
      return run(() => this.roster.removeMember(kind, holderId, memberId, this.remover(user, holderId, M)));
    }

    // --- parc de véhicules -----------------------------------------------------------

    @Get("vehicles")
    @ApiReturns("VehiclesView")
    @RequirePermission(perm(V, "view"))
    @ApiExtension("x-permission", perm(V, "view"))
    @ApiOperation({ summary: `Parc de véhicules ${def.label} (immatriculations, états, engagements, historique)` })
    vehicles(@Param("holderId") holderId: string, @CurrentUser() user: AuthUser): VehiclesView {
      return run(() => this.roster.vehicles(kind, holderId, this.reader(user, holderId, V)));
    }

    @Post("vehicles")
    @HttpCode(201)
    @ApiReturns("VehiclesView", { status: 201 })
    @RequirePermission(perm(V, "create"))
    @ApiExtension("x-permission", perm(V, "create"))
    @RequireScope(V.scope, "holderId")
    @ApiOperation({ summary: `Inscrire un véhicule dans le parc ${def.label} — dans SON entité pour un responsable`, description: "409 si l'immatriculation figure déjà dans un parc." })
    @ApiResponse({ status: 403, description: "Responsable : ce n'est pas son entité, ou aucune ne lui est affectée." })
    addVehicle(@Param("holderId") holderId: string, @Body() dto: NewVehicleDto, @CurrentUser() user: AuthUser): VehiclesView {
      return run(() => this.roster.addVehicle(kind, holderId, dto, this.writer(user, holderId, V)));
    }

    @Patch("vehicles/:vehicleId")
    @ApiReturns("VehiclesView")
    @RequirePermission(perm(V, "update"))
    @ApiExtension("x-permission", perm(V, "update"))
    @RequireScope(V.scope, "holderId")
    @ApiOperation({
      summary: `Modifier un véhicule ${def.label} : ses champs, son état, ou le réaffecter à une entité de même nature (\`holderId\`)`,
      description: "Rend le parc de l'entité de la route. 404 si le véhicule n'est pas dans ce parc ou si l'entité de réaffectation est inconnue ; 409 si l'immatriculation est prise ou si le véhicule est engagé (état, réaffectation).",
    })
    updateVehicle(
      @Param("holderId") holderId: string,
      @Param("vehicleId") vehicleId: string,
      @Body() dto: VehicleChangeDto,
      @CurrentUser() user: AuthUser,
    ): VehiclesView {
      return run(() => this.roster.updateVehicle(kind, holderId, vehicleId, dto, this.writer(user, holderId, V, dto.holderId)));
    }

    @Delete("vehicles/:vehicleId")
    @ApiReturns("VehiclesView")
    @RequirePermission(perm(V, "update"))
    @ApiExtension("x-permission", perm(V, "update"))
    @RequireScope(V.scope, "holderId")
    @ApiOperation({ summary: `Retirer un véhicule du parc ${def.label}`, description: "Réservé à l'administration et au responsable de l'entité (403 sinon). 409 si le véhicule est engagé sur un incident." })
    removeVehicle(@Param("holderId") holderId: string, @Param("vehicleId") vehicleId: string, @CurrentUser() user: AuthUser): VehiclesView {
      return run(() => this.roster.removeVehicle(kind, holderId, vehicleId, this.remover(user, holderId, V)));
    }
  }

  // Le contrat nomme chaque opération par son contrôleur : un nom par nature d'entité.
  Object.defineProperty(HolderRosterController, "name", { value: def.name });
  return HolderRosterController;
}

/** Un contrôleur par nature d'entité. */
export const ROSTER_CONTROLLERS: Type<unknown>[] = HOLDER_DEFS.map(rosterController);
