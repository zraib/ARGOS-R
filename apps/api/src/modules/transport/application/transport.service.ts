// ============================================================================
// IRIS — cas d'usage des mouvements de transport
//
// Lire les mouvements, en inscrire un, le modifier, le faire partir, déclarer
// un point de situation, l'arrivée, ou l'annuler. L'auteur de chaque geste est
// le compte de la session (nom relu dans le registre des comptes), l'heure est
// celle du serveur : rien de cela ne vient du corps de la requête.
//
// Un mouvement appartient à un incident : le compte ne lit et ne touche que
// les mouvements des incidents qu'il voit (doctrine de visibilité, que la
// couche HTTP résout en `sees`). Hors de sa portée, un mouvement lui est
// « introuvable ».
//
// À la lecture, chaque mouvement en route reçoit sa position du moment : la
// plus récente entre le dernier point de situation et le traceur GPS posé sur
// l'un de ses véhicules ; à défaut, celle que l'heure donne sur la ligne
// droite du départ à la destination (et l'écran le dit).
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  TRANSPORT_LIMITS,
  TransportNotFoundError,
  arriveMovement,
  cancelMovement,
  compareMovements,
  createMovement,
  departMovement,
  observeMovement,
  readReport,
  readTransportInput,
  removeIncidentMovements,
  reportMovement,
  updateMovement,
  type MovementReading,
  type ReportInput,
  type TransportContext,
  type TransportFields,
  type TransportInput,
  type TransportRecord,
  type TransportSide,
  type TransportState,
} from "@/modules/transport/domain/movement";
import {
  TRANSPORT_CLOCK,
  TRANSPORT_DIRECTORY,
  TRANSPORT_EVENTS,
  TRANSPORT_FLEET,
  TRANSPORT_INCIDENTS,
  TRANSPORT_STORE,
  TRANSPORT_TRACKERS,
  type FleetHolderKind,
  type FleetVehicle,
  type TransportClock,
  type TransportDirectory,
  type TransportEvents,
  type TransportFleet,
  type TransportIncidents,
  type TransportStore,
  type TransportTrackers,
} from "@/modules/transport/ports/transport.ports";

/** Un véhicule d'un mouvement, tel que l'écran le nomme. */
export interface MovementVehicle {
  id: string;
  plate: string;
  kind: string;
  unitName: string;
  /** Le véhicule est encore au parc (il a pu en être retiré depuis). */
  found: boolean;
}

/** Un mouvement tel que l'écran le reçoit : sans le marqueur de démonstration, avec ce qui se calcule à la lecture. */
export type TransportMovement = Omit<TransportRecord, "seeded"> &
  MovementReading & {
    /** Titre de l'incident. */
    incidentTitle: string;
    vehicles: MovementVehicle[];
  };

/** Ce que l'écran reçoit. */
export interface TransportBoardView {
  /** Les mouvements des incidents que le compte voit : en route d'abord, puis prévus, puis arrivés et annulés. */
  movements: TransportMovement[];
  /** Le compte peut inscrire un mouvement (`dispatch:create`). */
  canCreate: boolean;
  /** Le compte peut modifier, faire partir, suivre, annuler (`dispatch:update`). */
  canEdit: boolean;
  /** Les véhicules nommés des unités, pour composer un mouvement (vide sans droit d'écriture ou sans lecture de l'équipement). */
  fleet: FleetVehicle[];
}

/** Le compte qui lit ou agit. */
export interface TransportReader {
  username: string;
  canCreate: boolean;
  canEdit: boolean;
  /** Le compte lit le parc des unités (`equipment:view`). */
  seesFleet: boolean;
  /** L'incident est-il dans la portée du compte ? */
  sees(incidentId: string): boolean;
  /** Le côté du compte : un civil ne lit que les mouvements civils, et ceux dont il voit toutes les unités. */
  side: TransportSide;
  /** Voit-il les véhicules de cette entité ? */
  seesHolder(kind: FleetHolderKind, id: string): boolean;
}

const strip = ({ seeded: _seeded, ...m }: TransportRecord): Omit<TransportRecord, "seeded"> => m;

@Injectable()
export class TransportService {
  private state: TransportState;

  constructor(
    @Inject(TRANSPORT_STORE) private readonly store: TransportStore,
    @Inject(TRANSPORT_DIRECTORY) private readonly directory: TransportDirectory,
    @Inject(TRANSPORT_INCIDENTS) private readonly incidents: TransportIncidents,
    @Inject(TRANSPORT_FLEET) private readonly fleet: TransportFleet,
    @Inject(TRANSPORT_TRACKERS) private readonly trackers: TransportTrackers,
    @Inject(TRANSPORT_EVENTS) private readonly events: TransportEvents,
    @Inject(TRANSPORT_CLOCK) private readonly clock: TransportClock,
  ) {
    this.state = store.load();
  }

  /** Les mouvements des incidents que le compte voit. */
  async view(reader: TransportReader): Promise<TransportBoardView> {
    const now = this.clock.now();
    const visible = this.state.movements.filter((m) => this.reads(m, reader)).sort(compareMovements);
    const movements = await Promise.all(visible.map((m) => this.present(m, now, reader)));
    return {
      movements,
      canCreate: reader.canCreate,
      canEdit: reader.canEdit,
      fleet: reader.seesFleet && (reader.canCreate || reader.canEdit) ? this.fleet.list().filter((v) => reader.seesHolder(v.holderKind, v.unitId)) : [],
    };
  }

  /** Inscrit un mouvement pour un incident visible ; `depart` : il part à l'instant. */
  async create(input: TransportInput & { depart?: boolean }, reader: TransportReader): Promise<TransportBoardView> {
    const fields = readTransportInput(input);
    if (fields.incidentId !== undefined) this.incident(fields.incidentId, reader);
    this.checkVehicles(fields, reader);
    const { state } = createMovement(this.state, fields, { ...this.context(reader), departNow: input.depart === true, side: reader.side });
    this.commit(state);
    return this.view(reader);
  }

  async update(id: string, input: TransportInput, reader: TransportReader): Promise<TransportBoardView> {
    const before = this.movement(id, reader);
    const fields = readTransportInput(input);
    this.checkVehicles(fields, reader);
    // La liste envoyée remplace l'ancienne : les véhicules que le compte ne voit pas y restent.
    if (fields.vehicleIds) fields.vehicleIds = [...new Set([...fields.vehicleIds, ...before.vehicleIds.filter((v) => !this.seesVehicle(v, reader))])];
    const { state } = updateMovement(this.state, id, fields, this.context(reader));
    if (state !== this.state) this.commit(state);
    return this.view(reader);
  }

  async depart(id: string, reader: TransportReader): Promise<TransportBoardView> {
    this.movement(id, reader);
    this.commit(departMovement(this.state, id, this.context(reader)).state);
    return this.view(reader);
  }

  async report(id: string, input: ReportInput, reader: TransportReader): Promise<TransportBoardView> {
    this.movement(id, reader);
    this.commit(reportMovement(this.state, id, readReport(input), this.context(reader)).state);
    return this.view(reader);
  }

  async arrive(id: string, reader: TransportReader): Promise<TransportBoardView> {
    this.movement(id, reader);
    this.commit(arriveMovement(this.state, id, this.context(reader)).state);
    return this.view(reader);
  }

  async cancel(id: string, reason: unknown, reader: TransportReader): Promise<TransportBoardView> {
    this.movement(id, reader);
    this.commit(cancelMovement(this.state, id, reason, this.context(reader)).state);
    return this.view(reader);
  }

  /** Les mouvements de l'opération qui ne sont ni arrivés ni annulés, avec les entités dont ils emploient les véhicules. */
  pending(incidentId: string): { movement: TransportRecord; holders: { kind: FleetHolderKind; id: string }[] }[] {
    return this.state.movements
      .filter((m) => m.incidentId === incidentId && (m.status === "planned" || m.status === "en_route"))
      .map((movement) => ({ movement, holders: movement.vehicleIds.flatMap((id) => this.fleet.find(id) ?? []).map((v) => ({ kind: v.holderKind, id: v.unitId })) }));
  }

  /** L'opération est close : ce qui n'est pas parti ne partira pas ; ce qui roule arrive (ADR 0061). Rend combien. */
  closeIncident(incidentId: string, reason: string, by: string, only: (m: TransportRecord) => boolean = () => true): number {
    const planned = this.pending(incidentId).filter((p) => p.movement.status === "planned" && only(p.movement));
    if (planned.length === 0) return 0;
    const ctx = { at: this.clock.now().toISOString(), actor: { username: by, name: this.directory.nameOf(by) } };
    this.commit(planned.reduce((state, p) => cancelMovement(state, p.movement.id, reason, ctx).state, this.state));
    return planned.length;
  }

  /** Un incident supprimé emporte ses mouvements ; rend combien. */
  dropIncident(incidentId: string): number {
    const { state, removed } = removeIncidentMovements(this.state, incidentId);
    if (removed > 0) this.commit(state);
    return removed;
  }

  /** Des opérateurs ont-ils inscrit ou touché des mouvements pour cet incident ? (Les fiches d'exemple ne comptent pas.) */
  documents(incidentId: string): boolean {
    return this.state.movements.some((m) => m.incidentId === incidentId && m.seeded !== true);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = TRANSPORT_LIMITS;

  // --- interne ---------------------------------------------------------------------

  private async present(m: TransportRecord, now: Date, reader: TransportReader): Promise<TransportMovement> {
    const vehicleIds = m.vehicleIds.filter((id) => this.seesVehicle(id, reader));
    const fix = m.status === "en_route" && m.vehicleIds.length > 0 ? await this.trackers.lastFix(m.vehicleIds) : null;
    return {
      ...strip(m),
      vehicleIds,
      ...observeMovement(m, now, fix),
      incidentTitle: this.incidents.titleOf(m.incidentId) ?? m.incidentId,
      vehicles: vehicleIds.map((id) => {
        const v = this.fleet.find(id);
        return v ? { id, plate: v.plate, kind: v.kind, unitName: v.unitName, found: true } : { id, plate: id, kind: "other", unitName: "", found: false };
      }),
    };
  }

  /** L'incident doit exister ET être dans la portée du compte : sinon, pour lui, il n'existe pas. */
  private incident(incidentId: string, reader: TransportReader): void {
    if (this.incidents.titleOf(incidentId) === undefined || !reader.sees(incidentId)) {
      throw new TransportNotFoundError(`Incident ${incidentId} introuvable.`);
    }
  }

  private movement(id: string, reader: TransportReader): TransportRecord {
    const m = this.state.movements.find((x) => x.id === id);
    if (!m || !this.reads(m, reader)) throw new TransportNotFoundError(`Mouvement ${id} introuvable.`);
    return m;
  }

  /**
   * Un militaire lit tous les mouvements de l'incident ; un civil ceux de son
   * côté, et les convois militaires dont il voit chaque véhicule (leur unité
   * lui a été partagée).
   */
  private reads(m: TransportRecord, reader: TransportReader): boolean {
    if (!reader.sees(m.incidentId)) return false;
    if (reader.side === "military" || m.side === "civil") return true;
    return m.vehicleIds.length > 0 && m.vehicleIds.every((id) => this.fleet.find(id) !== undefined && this.seesVehicle(id, reader));
  }

  /** Un véhicule retiré du parc n'est plus à personne : il reste nommé par son numéro. */
  private seesVehicle(id: string, reader: TransportReader): boolean {
    const v = this.fleet.find(id);
    return !v || reader.seesHolder(v.holderKind, v.unitId);
  }

  private checkVehicles(fields: TransportFields, reader: TransportReader): void {
    for (const id of fields.vehicleIds ?? []) {
      if (!this.fleet.find(id) || !this.seesVehicle(id, reader)) throw new TransportNotFoundError(`Véhicule ${id} inconnu du parc des unités.`);
    }
  }

  private context(reader: TransportReader): TransportContext {
    return { at: this.clock.now().toISOString(), actor: { username: reader.username, name: this.directory.nameOf(reader.username) } };
  }

  private commit(state: TransportState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }
}
