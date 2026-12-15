// ============================================================================
// IRIS — cas d'usage de la liste nominative et du parc de véhicules des unités
//
// Lire la liste ou le parc d'une unité ; y inscrire une fiche ; la modifier
// (champs, disponibilité ou état, mutation vers une autre unité) ; la retirer.
//
// L'auteur d'un geste est le compte de la session (nom relu dans le registre
// des comptes), l'heure celle du serveur : rien de cela ne vient de la
// requête. Les droits et le cantonnement d'un responsable à SON unité sont
// tenus par les gardes de la route ; ce que le compte peut faire est redit à
// l'écran (`canAdd`, `canEdit`, `canRemove`), pour qu'il ne propose que ce
// que le serveur acceptera.
//
// Tout se fait sans attente entre la vérification et l'écriture : deux
// inscriptions simultanées du même matricule ne passent pas toutes les deux.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  ROSTER_LIMITS,
  RosterNotFoundError,
  RosterValidationError,
  addMember,
  addVehicle,
  compareMembers,
  compareVehicles,
  readMemberInput,
  readVehicleInput,
  removeMember,
  removeVehicle,
  updateMember,
  updateVehicle,
  type Member,
  type MemberInput,
  type RosterContext,
  type RosterState,
  type Vehicle,
  type VehicleInput,
} from "@/modules/roster/domain/roster";
import {
  ROSTER_CLOCK,
  ROSTER_DIRECTORY,
  ROSTER_EVENTS,
  ROSTER_STORE,
  ROSTER_UNITS,
  type RosterClock,
  type RosterDirectory,
  type RosterEvents,
  type RosterStore,
  type RosterUnit,
  type RosterUnits,
} from "@/modules/roster/ports/roster.ports";

/** Une fiche telle que l'écran la reçoit : sans le marqueur de démonstration. */
export type MemberView = Omit<Member, "seeded">;
export type VehicleView = Omit<Vehicle, "seeded">;

/** Une unité de la station, pour nommer celle où l'on mute une fiche. */
export interface UnitRef {
  unitId: string;
  name: string;
}

/** Ce que le compte peut faire sur la liste ou le parc lu. */
export interface RosterRights {
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
}

/** La liste nominative d'une unité. */
export interface MembersView extends RosterRights {
  unitId: string;
  unitName: string;
  /** L'effectif que l'unité déclare (un nombre, tenu par la fiche de l'unité). */
  declared: number;
  /** Par disponibilité (déployés d'abord), puis par nom. */
  members: MemberView[];
  /** Les unités de la station, triées par nom (destinations d'une mutation). */
  units: UnitRef[];
}

/** Le parc de véhicules d'une unité. */
export interface VehiclesView extends RosterRights {
  unitId: string;
  unitName: string;
  /** Par état (engagés d'abord), puis par immatriculation. */
  vehicles: VehicleView[];
  units: UnitRef[];
}

/** Un véhicule de la station et le nom de son unité. */
export interface FleetEntry {
  id: string;
  plate: string;
  kind: string;
  model: string;
  status: string;
  unitId: string;
  unitName: string;
}

/** Le compte qui lit ou agit, et ce qu'il peut faire sur CETTE unité. */
export interface RosterReader extends RosterRights {
  username: string;
}

const strip = <T extends { seeded?: boolean }>({ seeded: _seeded, ...card }: T): Omit<T, "seeded"> => card;

@Injectable()
export class RosterService {
  private state: RosterState;

  constructor(
    @Inject(ROSTER_STORE) private readonly store: RosterStore,
    @Inject(ROSTER_DIRECTORY) private readonly directory: RosterDirectory,
    @Inject(ROSTER_UNITS) private readonly units: RosterUnits,
    @Inject(ROSTER_EVENTS) private readonly events: RosterEvents,
    @Inject(ROSTER_CLOCK) private readonly clock: RosterClock,
  ) {
    this.state = store.load();
  }

  // --- liste nominative --------------------------------------------------------

  members(unitId: string, reader: RosterReader): MembersView {
    const unit = this.unit(unitId);
    return {
      unitId: unit.id,
      unitName: unit.name,
      declared: unit.declared,
      members: this.state.members.filter((m) => m.unitId === unit.id).sort(compareMembers).map(strip),
      units: this.unitRefs(),
      ...this.rights(reader),
    };
  }

  addMember(unitId: string, input: MemberInput, reader: RosterReader): MembersView {
    this.unit(unitId);
    const { unitId: _ignored, ...fields } = readMemberInput(input);
    const { state } = addMember(this.state, unitId, fields, this.context(reader));
    this.commit(state, [unitId]);
    return this.members(unitId, reader);
  }

  updateMember(unitId: string, memberId: string, input: MemberInput, reader: RosterReader): MembersView {
    this.unit(unitId);
    this.memberOf(unitId, memberId);
    const fields = readMemberInput(input);
    if (Object.keys(fields).length === 0) throw new RosterValidationError("Rien à modifier.");
    const before = this.state;
    const { state, member } = updateMember(this.state, memberId, fields, this.context(reader));
    if (state !== before) this.commit(state, [...new Set([unitId, member.unitId])]);
    return this.members(unitId, reader);
  }

  removeMember(unitId: string, memberId: string, reader: RosterReader): MembersView {
    this.unit(unitId);
    this.memberOf(unitId, memberId);
    const { state } = removeMember(this.state, memberId);
    this.commit(state, [unitId]);
    return this.members(unitId, reader);
  }

  // --- parc de véhicules ---------------------------------------------------------

  vehicles(unitId: string, reader: RosterReader): VehiclesView {
    const unit = this.unit(unitId);
    return {
      unitId: unit.id,
      unitName: unit.name,
      vehicles: this.state.vehicles.filter((v) => v.unitId === unit.id).sort(compareVehicles).map(strip),
      units: this.unitRefs(),
      ...this.rights(reader),
    };
  }

  addVehicle(unitId: string, input: VehicleInput, reader: RosterReader): VehiclesView {
    this.unit(unitId);
    const { unitId: _ignored, ...fields } = readVehicleInput(input);
    const { state } = addVehicle(this.state, unitId, fields, this.context(reader));
    this.commit(state, [unitId]);
    return this.vehicles(unitId, reader);
  }

  updateVehicle(unitId: string, vehicleId: string, input: VehicleInput, reader: RosterReader): VehiclesView {
    this.unit(unitId);
    this.vehicleOf(unitId, vehicleId);
    const fields = readVehicleInput(input);
    if (Object.keys(fields).length === 0) throw new RosterValidationError("Rien à modifier.");
    const before = this.state;
    const { state, vehicle } = updateVehicle(this.state, vehicleId, fields, this.context(reader));
    if (state !== before) this.commit(state, [...new Set([unitId, vehicle.unitId])]);
    return this.vehicles(unitId, reader);
  }

  removeVehicle(unitId: string, vehicleId: string, reader: RosterReader): VehiclesView {
    this.unit(unitId);
    this.vehicleOf(unitId, vehicleId);
    const { state } = removeVehicle(this.state, vehicleId);
    this.commit(state, [unitId]);
    return this.vehicles(unitId, reader);
  }

  /**
   * Tous les véhicules de la station, avec le nom de leur unité, par unité puis
   * par immatriculation. Lecture pour les autres modules (les mouvements de
   * transport, ADR 0028) : chacun garde ses propres droits.
   */
  fleet(): FleetEntry[] {
    const names = new Map(this.unitRefs().map((u) => [u.unitId, u.name]));
    return this.state.vehicles
      .map((v) => ({ id: v.id, plate: v.plate, kind: v.kind, model: v.model, status: v.status, unitId: v.unitId, unitName: names.get(v.unitId) ?? v.unitId }))
      .sort((a, b) => a.unitName.localeCompare(b.unitName, "fr") || a.plate.localeCompare(b.plate, "fr"));
  }

  /** Un véhicule de la station, quelle que soit son unité. */
  findVehicle(vehicleId: string): FleetEntry | undefined {
    const v = this.state.vehicles.find((x) => x.id === vehicleId);
    if (!v) return undefined;
    return { id: v.id, plate: v.plate, kind: v.kind, model: v.model, status: v.status, unitId: v.unitId, unitName: this.units.find(v.unitId)?.name ?? v.unitId };
  }

  /** Des opérateurs ont-ils inscrit des personnes ou des véhicules dans cette unité ? (Les fiches d'exemple ne comptent pas.) */
  usesUnit(unitId: string): boolean {
    return [...this.state.members, ...this.state.vehicles].some((c) => c.unitId === unitId && c.seeded !== true);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = ROSTER_LIMITS;

  // --- interne ---------------------------------------------------------------------

  private unit(unitId: string): RosterUnit {
    const unit = this.units.find(unitId);
    if (!unit) throw new RosterNotFoundError(`Unité ${unitId} introuvable.`);
    return unit;
  }

  /** La fiche doit être dans l'unité de la route : sinon, pour ce chemin, elle n'existe pas. */
  private memberOf(unitId: string, memberId: string): Member {
    const m = this.state.members.find((x) => x.id === memberId && x.unitId === unitId);
    if (!m) throw new RosterNotFoundError(`Personne ${memberId} introuvable dans l'unité ${unitId}.`);
    return m;
  }

  private vehicleOf(unitId: string, vehicleId: string): Vehicle {
    const v = this.state.vehicles.find((x) => x.id === vehicleId && x.unitId === unitId);
    if (!v) throw new RosterNotFoundError(`Véhicule ${vehicleId} introuvable dans l'unité ${unitId}.`);
    return v;
  }

  private unitRefs(): UnitRef[] {
    return this.units
      .list()
      .map((u) => ({ unitId: u.id, name: u.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }

  private rights(reader: RosterReader): RosterRights {
    return { canAdd: reader.canAdd, canEdit: reader.canEdit, canRemove: reader.canRemove };
  }

  private context(reader: RosterReader): RosterContext {
    return {
      at: this.clock.now().toISOString(),
      actor: { username: reader.username, name: this.directory.nameOf(reader.username) || reader.username },
      unitName: (id) => this.units.find(id)?.name,
    };
  }

  private commit(state: RosterState, unitIds: string[]): void {
    this.state = state;
    this.store.save(state);
    this.events.changed(unitIds);
  }
}
