// ============================================================================
// IRIS — cas d'usage de la liste nominative et du parc de véhicules des entités
//
// Lire la liste ou le parc d'une entité (unité, hôpital, abri, site
// mortuaire) ; y inscrire une fiche ; la modifier (champs, disponibilité ou
// état, mutation vers une autre entité de même nature) ; la retirer. Lire
// TOUTES les fiches de la station, pour la recherche du personnel et des
// moyens. Engager des fiches sur un incident et les libérer, pour le registre
// des engagements (ADR 0032), qui en tient le journal.
//
// L'auteur d'un geste est le compte de la session (nom relu dans le registre
// des comptes), l'heure celle du serveur : rien de cela ne vient de la
// requête. Les droits et le cantonnement d'un responsable à SON entité sont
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
  maskCard,
  attachEngagement,
  compareMembers,
  compareVehicles,
  engageCards,
  engageable,
  readMemberInput,
  readVehicleInput,
  releaseCard,
  removeMember,
  removeVehicle,
  updateMember,
  updateVehicle,
  type CardEngagement,
  type CardRef,
  type HolderKind,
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
  ROSTER_HOLDERS,
  ROSTER_STORE,
  type RosterClock,
  type RosterDirectory,
  type RosterEvents,
  type RosterHolder,
  type RosterHolders,
  type RosterStore,
} from "@/modules/roster/ports/roster.ports";

/** Une fiche telle que l'écran la reçoit : sans le marqueur de démonstration. */
export type MemberView = Omit<Member, "seeded">;
export type VehicleView = Omit<Vehicle, "seeded">;

/** Une entité de la station, pour nommer celle où l'on mute une fiche. */
export interface HolderRef {
  kind: HolderKind;
  id: string;
  name: string;
  city: string;
}

/** Ce que le compte peut faire sur la liste ou le parc lu. */
export interface RosterRights {
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
}

/** La liste nominative d'une entité. */
export interface MembersView extends RosterRights {
  holderKind: HolderKind;
  holderId: string;
  holderName: string;
  /** L'effectif que l'entité déclare (un nombre, tenu par sa fiche). */
  declared: number;
  /** Par disponibilité (déployés d'abord), puis par nom. */
  members: MemberView[];
  /** Les entités de même nature, triées par nom (destinations d'une mutation). */
  holders: HolderRef[];
}

/** Le parc de véhicules d'une entité. */
export interface VehiclesView extends RosterRights {
  holderKind: HolderKind;
  holderId: string;
  holderName: string;
  /** Par état (engagés d'abord), puis par immatriculation. */
  vehicles: VehicleView[];
  holders: HolderRef[];
}

/** Une personne de la station, sans son historique, avec le nom et la ville de son entité. */
export type PersonEntry = Omit<Member, "seeded" | "history"> & { holderName: string; holderCity: string };
/** Un véhicule de la station, sans son historique, avec le nom et la ville de son entité. */
export type VehicleEntry = Omit<Vehicle, "seeded" | "history"> & { holderName: string; holderCity: string };

/** Un véhicule de la station et le nom de son entité (lecture pour les mouvements de transport). */
export interface FleetEntry {
  id: string;
  plate: string;
  kind: string;
  model: string;
  status: string;
  /** L'entité qui tient le véhicule (une unité le plus souvent ; nom historique du champ), et sa sorte. */
  holderKind: HolderKind;
  unitId: string;
  unitName: string;
}

/** Le compte qui lit ou agit, et ce qu'il peut faire sur CETTE entité. */
export interface RosterReader extends RosterRights {
  username: string;
  /** Les incidents que le lecteur voit ; absent : tous (gestes internes, tests). */
  sees?: (incidentId: string) => boolean;
  /** Les entités que le lecteur voit ; absent : toutes. Un civil ne lit pas celles des militaires (ADR 0041). */
  seesHolder?: (kind: HolderKind, id: string) => boolean;
}

/** Ce qu'un incident hors de portée devient sur une fiche (le même mot que les recherches). */
const ELSEWHERE = "Une autre opération";

/** Ce que le registre des engagements demande d'engager. */
export interface EngageRequest extends CardRef {
  engagement: CardEngagement;
}

const strip = <T extends { seeded?: boolean }>({ seeded: _seeded, ...card }: T): Omit<T, "seeded"> => card;
const KIND_LABEL: Record<HolderKind, string> = { unit: "Unité", hospital: "Établissement", field_hospital: "Hôpital de campagne", shelter: "Abri", morgue: "Site mortuaire" };

@Injectable()
export class RosterService {
  private state: RosterState;

  constructor(
    @Inject(ROSTER_STORE) private readonly store: RosterStore,
    @Inject(ROSTER_DIRECTORY) private readonly directory: RosterDirectory,
    @Inject(ROSTER_HOLDERS) private readonly holders: RosterHolders,
    @Inject(ROSTER_EVENTS) private readonly events: RosterEvents,
    @Inject(ROSTER_CLOCK) private readonly clock: RosterClock,
  ) {
    this.state = store.load();
  }

  // --- liste nominative --------------------------------------------------------

  members(kind: HolderKind, holderId: string, reader: RosterReader): MembersView {
    const holder = this.holder(kind, holderId, reader);
    return {
      holderKind: kind,
      holderId: holder.id,
      holderName: holder.name,
      declared: holder.declared,
      members: this.state.members.filter((m) => m.holderKind === kind && m.holderId === holder.id).sort(compareMembers).map((m) => this.seen(m, reader)),
      holders: this.holderRefs(kind, reader),
      ...this.rights(reader),
    };
  }

  addMember(kind: HolderKind, holderId: string, input: MemberInput, reader: RosterReader): MembersView {
    this.holder(kind, holderId, reader);
    const { holderId: _ignored, ...fields } = readMemberInput(input);
    const { state } = addMember(this.state, kind, holderId, fields, this.context(reader.username));
    this.commit(state, [holderId]);
    return this.members(kind, holderId, reader);
  }

  updateMember(kind: HolderKind, holderId: string, memberId: string, input: MemberInput, reader: RosterReader): MembersView {
    this.holder(kind, holderId, reader);
    this.memberOf(kind, holderId, memberId);
    const fields = readMemberInput(input);
    if (fields.holderId) this.holder(kind, fields.holderId, reader);
    if (Object.keys(fields).length === 0) throw new RosterValidationError("Rien à modifier.");
    const before = this.state;
    const { state, member } = updateMember(this.state, memberId, fields, this.context(reader.username));
    if (state !== before) this.commit(state, [...new Set([holderId, member.holderId])]);
    return this.members(kind, holderId, reader);
  }

  removeMember(kind: HolderKind, holderId: string, memberId: string, reader: RosterReader): MembersView {
    this.holder(kind, holderId, reader);
    this.memberOf(kind, holderId, memberId);
    const { state } = removeMember(this.state, memberId);
    this.commit(state, [holderId]);
    return this.members(kind, holderId, reader);
  }

  /** Une fiche servie à un lecteur : sans marque de démonstration, l'incident hors de portée tu. */
  private seen<C extends Member | Vehicle>(card: C, reader: RosterReader): Omit<C, "seeded"> {
    return strip(reader.sees ? maskCard(card, reader.sees, ELSEWHERE) : card);
  }

  // --- parc de véhicules ---------------------------------------------------------

  vehicles(kind: HolderKind, holderId: string, reader: RosterReader): VehiclesView {
    const holder = this.holder(kind, holderId, reader);
    return {
      holderKind: kind,
      holderId: holder.id,
      holderName: holder.name,
      vehicles: this.state.vehicles.filter((v) => v.holderKind === kind && v.holderId === holder.id).sort(compareVehicles).map((v) => this.seen(v, reader)),
      holders: this.holderRefs(kind, reader),
      ...this.rights(reader),
    };
  }

  addVehicle(kind: HolderKind, holderId: string, input: VehicleInput, reader: RosterReader): VehiclesView {
    this.holder(kind, holderId, reader);
    const { holderId: _ignored, ...fields } = readVehicleInput(input);
    const { state } = addVehicle(this.state, kind, holderId, fields, this.context(reader.username));
    this.commit(state, [holderId]);
    return this.vehicles(kind, holderId, reader);
  }

  updateVehicle(kind: HolderKind, holderId: string, vehicleId: string, input: VehicleInput, reader: RosterReader): VehiclesView {
    this.holder(kind, holderId, reader);
    this.vehicleOf(kind, holderId, vehicleId);
    const fields = readVehicleInput(input);
    if (fields.holderId) this.holder(kind, fields.holderId, reader);
    if (Object.keys(fields).length === 0) throw new RosterValidationError("Rien à modifier.");
    const before = this.state;
    const { state, vehicle } = updateVehicle(this.state, vehicleId, fields, this.context(reader.username));
    if (state !== before) this.commit(state, [...new Set([holderId, vehicle.holderId])]);
    return this.vehicles(kind, holderId, reader);
  }

  removeVehicle(kind: HolderKind, holderId: string, vehicleId: string, reader: RosterReader): VehiclesView {
    this.holder(kind, holderId, reader);
    this.vehicleOf(kind, holderId, vehicleId);
    const { state } = removeVehicle(this.state, vehicleId);
    this.commit(state, [holderId]);
    return this.vehicles(kind, holderId, reader);
  }

  // --- toute la station (recherche du personnel et des moyens) ----------------------

  /** Toutes les personnes de la station, par nom ; `only` restreint à une entité (un responsable lit la sienne). */
  people(only?: { kind: HolderKind; id: string }): PersonEntry[] {
    const names = this.namesOf();
    return this.state.members
      .filter((m) => !only || (m.holderKind === only.kind && m.holderId === only.id))
      .map(({ seeded: _s, history: _h, ...m }) => ({ ...m, ...this.place(names, m.holderKind, m.holderId) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.matricule.localeCompare(b.matricule, "fr"));
  }

  /** Une personne et son historique, avec le nom de son entité. */
  person(memberId: string): (MemberView & { holderName: string; holderCity: string }) | undefined {
    const m = this.state.members.find((x) => x.id === memberId);
    if (!m) return undefined;
    return { ...strip(m), ...this.place(this.namesOf(), m.holderKind, m.holderId) };
  }

  /** Tous les véhicules de la station, par entité puis par immatriculation. */
  allVehicles(): VehicleEntry[] {
    const names = this.namesOf();
    return this.state.vehicles
      .map(({ seeded: _s, history: _h, ...v }) => ({ ...v, ...this.place(names, v.holderKind, v.holderId) }))
      .sort((a, b) => a.holderName.localeCompare(b.holderName, "fr") || a.plate.localeCompare(b.plate, "fr"));
  }

  /** Un véhicule et son historique, avec le nom de son entité. */
  vehicle(vehicleId: string): (VehicleView & { holderName: string; holderCity: string }) | undefined {
    const v = this.state.vehicles.find((x) => x.id === vehicleId);
    if (!v) return undefined;
    return { ...strip(v), ...this.place(this.namesOf(), v.holderKind, v.holderId) };
  }

  /**
   * Tous les véhicules de la station, avec le nom de leur entité, par entité
   * puis par immatriculation. Lecture pour les autres modules (les mouvements
   * de transport, ADR 0028) : chacun garde ses propres droits.
   */
  fleet(): FleetEntry[] {
    return this.allVehicles().map((v) => ({ id: v.id, plate: v.plate, kind: v.kind, model: v.model, status: v.status, holderKind: v.holderKind, unitId: v.holderId, unitName: v.holderName }));
  }

  /** Un véhicule de la station, quelle que soit son entité. */
  findVehicle(vehicleId: string): FleetEntry | undefined {
    const v = this.state.vehicles.find((x) => x.id === vehicleId);
    if (!v) return undefined;
    return { id: v.id, plate: v.plate, kind: v.kind, model: v.model, status: v.status, holderKind: v.holderKind, unitId: v.holderId, unitName: this.holders.find(v.holderKind, v.holderId)?.name ?? v.holderId };
  }

  // --- engagements (appelés par le registre des engagements) ------------------------

  /** La fiche peut-elle partir ? Rend la raison du refus, ou `null`. */
  refusal(ref: CardRef): { reason: string; missing: boolean } | null {
    const check = engageable(this.state, ref);
    return check.ok ? null : { reason: check.reason, missing: check.missing === true };
  }

  /** Ce que la fiche dit d'elle, pour l'inscrire au registre des engagements. */
  describe(ref: CardRef): { label: string; detail: string; holderKind: HolderKind; holderId: string; holderName: string } | undefined {
    const names = this.namesOf();
    if (ref.kind === "person") {
      const m = this.state.members.find((x) => x.id === ref.id);
      if (!m) return undefined;
      return {
        label: [m.grade, m.nom].filter(Boolean).join(" "),
        detail: [m.fonction, m.spec].filter(Boolean).join(" · ") || m.matricule,
        holderKind: m.holderKind,
        holderId: m.holderId,
        holderName: this.place(names, m.holderKind, m.holderId).holderName,
      };
    }
    const v = this.state.vehicles.find((x) => x.id === ref.id);
    if (!v) return undefined;
    return { label: v.plate, detail: v.model, holderKind: v.holderKind, holderId: v.holderId, holderName: this.place(names, v.holderKind, v.holderId).holderName };
  }

  /** Engage des fiches : toutes ou aucune. */
  engage(requests: readonly EngageRequest[], username: string): void {
    if (requests.length === 0) return;
    const state = engageCards(this.state, requests, this.context(username));
    this.commit(state, [...new Set(requests.map((r) => this.holderIdOf(r)).filter((x): x is string => !!x))]);
  }

  /** Libère une fiche de cet engagement, vers la disponibilité ou l'état de retour. */
  release(ref: CardRef, engagementId: string, back: string, username: string): void {
    const before = this.state;
    const state = releaseCard(this.state, ref, engagementId, back, this.context(username));
    if (state !== before) this.commit(state, [this.holderIdOf(ref)].filter((x): x is string => !!x));
  }

  /** Inscrit l'engagement de démonstration d'une fiche déjà en mission. */
  attach(ref: CardRef, engagement: CardEngagement): void {
    const before = this.state;
    const state = attachEngagement(this.state, ref, engagement);
    if (state !== before) this.commit(state, [this.holderIdOf(ref)].filter((x): x is string => !!x));
  }

  /** Les fiches de démonstration en mission sans engagement inscrit : à adopter par le registre des engagements. */
  demoInMission(): { ref: CardRef; holderKind: HolderKind }[] {
    return [
      ...this.state.members.filter((m) => m.seeded && m.status === "deployed" && !m.engagement).map((m) => ({ ref: { kind: "person" as const, id: m.id }, holderKind: m.holderKind })),
      ...this.state.vehicles.filter((v) => v.seeded && v.status === "engaged" && !v.engagement).map((v) => ({ ref: { kind: "vehicle" as const, id: v.id }, holderKind: v.holderKind })),
    ];
  }

  /** Toutes les entités de la station, par nature puis par nom. */
  allHolders(): HolderRef[] {
    return this.holders
      .list()
      .map((h) => ({ kind: h.kind, id: h.id, name: h.name, city: h.city }))
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, "fr"));
  }

  // --- usages -------------------------------------------------------------------

  /** Ce que l'entité tient encore : de quoi refuser de la retirer. */
  heldBy(kind: HolderKind, holderId: string): { members: number; vehicles: number } {
    const mine = (c: { holderKind: HolderKind; holderId: string }) => c.holderKind === kind && c.holderId === holderId;
    return { members: this.state.members.filter(mine).length, vehicles: this.state.vehicles.filter(mine).length };
  }

  /** Des opérateurs ont-ils inscrit des personnes ou des véhicules dans cette entité ? (Les fiches d'exemple ne comptent pas.) */
  usesHolder(kind: HolderKind, holderId: string): boolean {
    return [...this.state.members, ...this.state.vehicles].some((c) => c.holderKind === kind && c.holderId === holderId && c.seeded !== true);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = ROSTER_LIMITS;

  // --- interne ---------------------------------------------------------------------

  /** L'entité doit exister ET être visible du lecteur : sinon, pour lui, elle n'existe pas. */
  private holder(kind: HolderKind, holderId: string, reader: RosterReader): RosterHolder {
    const holder = this.holders.find(kind, holderId);
    if (!holder || reader.seesHolder?.(kind, holderId) === false) throw new RosterNotFoundError(`${KIND_LABEL[kind]} ${holderId} introuvable.`);
    return holder;
  }

  private holderIdOf(ref: CardRef): string | undefined {
    return ref.kind === "person" ? this.state.members.find((m) => m.id === ref.id)?.holderId : this.state.vehicles.find((v) => v.id === ref.id)?.holderId;
  }

  /** La fiche doit être dans l'entité de la route : sinon, pour ce chemin, elle n'existe pas. */
  private memberOf(kind: HolderKind, holderId: string, memberId: string): Member {
    const m = this.state.members.find((x) => x.id === memberId && x.holderKind === kind && x.holderId === holderId);
    if (!m) throw new RosterNotFoundError(`Personne ${memberId} introuvable dans ${holderId}.`);
    return m;
  }

  private vehicleOf(kind: HolderKind, holderId: string, vehicleId: string): Vehicle {
    const v = this.state.vehicles.find((x) => x.id === vehicleId && x.holderKind === kind && x.holderId === holderId);
    if (!v) throw new RosterNotFoundError(`Véhicule ${vehicleId} introuvable dans ${holderId}.`);
    return v;
  }

  private holderRefs(kind: HolderKind, reader: RosterReader): HolderRef[] {
    return this.holders
      .list(kind)
      .filter((h) => reader.seesHolder?.(kind, h.id) !== false)
      .map((h) => ({ kind: h.kind, id: h.id, name: h.name, city: h.city }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }

  /** Noms et villes des entités, lus une fois par lecture de toute la station. */
  private namesOf(): Map<string, RosterHolder> {
    return new Map(this.holders.list().map((h) => [`${h.kind}:${h.id}`, h]));
  }

  private place(names: Map<string, RosterHolder>, kind: HolderKind, id: string): { holderName: string; holderCity: string } {
    const h = names.get(`${kind}:${id}`);
    return { holderName: h?.name ?? id, holderCity: h?.city ?? "" };
  }

  private rights(reader: RosterReader): RosterRights {
    return { canAdd: reader.canAdd, canEdit: reader.canEdit, canRemove: reader.canRemove };
  }

  private context(username: string): RosterContext {
    return {
      at: this.clock.now().toISOString(),
      actor: { username, name: this.directory.nameOf(username) || username },
      holderName: (kind, id) => this.holders.find(kind, id)?.name,
    };
  }

  private commit(state: RosterState, holderIds: string[]): void {
    this.state = state;
    this.store.save(state);
    this.events.changed(holderIds);
  }
}
