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
// Un convoi peut répondre à une demande (ADR 0094) : la file l'inscrit par
// `send` et suit ce qu'il devient par `observe`. Il peut emporter du matériel
// pris dans les parcs, qui y rentre s'il est annulé.
//
// À la lecture, chaque mouvement en route reçoit sa position du moment : la
// plus récente entre le dernier point de situation et le traceur GPS posé sur
// l'un de ses véhicules ; à défaut, celle que l'heure donne sur l'itinéraire
// suivi, ou sur la ligne droite s'il n'est pas indiqué (et l'écran le dit).
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  TRANSPORT_LIMITS,
  TransportNotFoundError,
  TransportSideError,
  TransportValidationError,
  arriveMovement,
  assertComplete,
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
  type TransportLoad,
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
  TRANSPORT_ROADS,
  TRANSPORT_STOCK,
  TRANSPORT_STORE,
  TRANSPORT_TRACKERS,
  type FleetHolderKind,
  type FleetVehicle,
  type LoadRequest,
  type MovementNews,
  type MovementObserver,
  type RoadBar,
  type RoadChange,
  type TracedRoad,
  type TransportClock,
  type TransportDirectory,
  type TransportEvents,
  type TransportFleet,
  type TransportIncidents,
  type TransportRoads,
  type TransportStock,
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
export type TransportMovement = Omit<TransportRecord, "seeded" | "forCivil"> &
  MovementReading & {
    /** Ce compte le conduit : il le modifie, le fait partir, le suit, l'annule. Chaque côté conduit ses convois. */
    canConduct: boolean;
    /** Ce compte peut en déclarer l'arrivée : il le conduit, ou c'est à lui qu'il vient. */
    canReceive: boolean;
    /** Son départ et ses moyens sont tus : il vient des militaires, pour un civil. */
    discreet: boolean;
    /** Titre de l'incident. */
    incidentTitle: string;
    vehicles: MovementVehicle[];
    /** L'itinéraire suivi ; absent quand personne ne l'a indiqué, ou qu'il a été effacé. */
    route?: TracedRoad;
    /** Le chemin à dessiner, du départ à la destination par cet itinéraire ; vide sans itinéraire ouvert. */
    road: [number, number][];
    /** Ce qui barre la route devant lui, en place d'abord (ADR 0073). */
    bars: RoadBar[];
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
  /** Conduit-il les convois de ce côté ? */
  conducts(side: TransportSide): boolean;
  /** Ce texte, sans les noms des moyens que le compte ne voit pas. */
  mask(text: string): string;
  /** Prend du matériel dans les parcs, avec les droits du compte ; lève si l'un d'eux s'y oppose. */
  takeStock(request: LoadRequest): TransportLoad[];
}

/** La demande à laquelle un convoi répond. */
export interface AnsweredNeed {
  needId: string;
  /** Elle vient des civils : ils voient le convoi arriver. */
  forCivil: boolean;
}

/** Ce qu'une requête peut porter pour inscrire un convoi. */
export type NewMovementInput = TransportInput & { depart?: boolean; stock?: unknown };

/** Ce que lit celui qui voudrait conduire le convoi de l'autre côté. */
const CONDUCTED_BY: Record<TransportSide, string> = {
  military: "Ce convoi est conduit par les militaires : le PC tactique et le PC FAR le suivent.",
  civil: "Ce convoi est conduit par les civils : le PC opérationnel le suit.",
};

/** Points d'un chemin rendu à l'écran, au plus : assez pour le dessiner. */
const DRAWN_POINTS = 200;
const drawn = (path: [number, number][]): [number, number][] => {
  const step = Math.ceil(path.length / DRAWN_POINTS);
  return step <= 1 ? path : path.filter((_, i) => i % step === 0 || i === path.length - 1);
};

const strip = ({ seeded: _seeded, forCivil: _forCivil, ...m }: TransportRecord): Omit<TransportRecord, "seeded" | "forCivil"> => m;
const sideOf = (m: TransportRecord): TransportSide => m.side ?? "military";

@Injectable()
export class TransportService {
  private state: TransportState;
  private readonly observers: MovementObserver[] = [];

  constructor(
    @Inject(TRANSPORT_STORE) private readonly store: TransportStore,
    @Inject(TRANSPORT_DIRECTORY) private readonly directory: TransportDirectory,
    @Inject(TRANSPORT_INCIDENTS) private readonly incidents: TransportIncidents,
    @Inject(TRANSPORT_FLEET) private readonly fleet: TransportFleet,
    @Inject(TRANSPORT_TRACKERS) private readonly trackers: TransportTrackers,
    @Inject(TRANSPORT_ROADS) private readonly roads: TransportRoads,
    @Inject(TRANSPORT_STOCK) private readonly stock: TransportStock,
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

  /** Suit ce que deviennent les convois. */
  observe(observer: MovementObserver): void {
    this.observers.push(observer);
  }

  /** Le mouvement tel qu'il est gardé, ou rien. */
  find(id: string): TransportRecord | undefined {
    return this.state.movements.find((m) => m.id === id);
  }

  /** Inscrit un mouvement pour un incident visible ; `depart` : il part à l'instant. */
  async create(input: NewMovementInput, reader: TransportReader): Promise<TransportBoardView> {
    this.send(input, reader);
    return this.view(reader);
  }

  /**
   * Inscrit un mouvement, qui répond ou non à une demande. Tout ce qui peut être
   * refusé l'est avant de prendre du matériel : un parc n'est pas entamé pour un
   * convoi qui n'existe pas.
   */
  send(input: NewMovementInput, reader: TransportReader, answers?: AnsweredNeed): TransportRecord {
    const fields = readTransportInput(input);
    if (fields.incidentId !== undefined) this.incident(fields.incidentId, reader);
    this.checkVehicles(fields, reader);
    if (fields.incidentId !== undefined) this.checkRoute(fields.routeId, fields.incidentId);
    assertComplete(this.state, fields);
    const wanted = Array.isArray(input.stock) ? input.stock : [];
    const loads = wanted.length > 0 ? reader.takeStock({ incidentId: fields.incidentId, mission: fields.label, items: wanted }) : [];
    const { state, movement } = createMovement(this.state, fields, {
      ...this.context(reader.username),
      departNow: input.depart === true,
      side: reader.side,
      loads,
      ...(answers ? { needId: answers.needId, forCivil: answers.forCivil } : {}),
    });
    this.commit(state);
    return movement;
  }

  async update(id: string, input: TransportInput, reader: TransportReader): Promise<TransportBoardView> {
    const before = this.conducted(id, reader);
    const fields = readTransportInput(input);
    this.checkVehicles(fields, reader);
    if (fields.routeId !== before.routeId) this.checkRoute(fields.routeId, before.incidentId);
    // La liste envoyée remplace l'ancienne : les véhicules que le compte ne voit pas y restent.
    if (fields.vehicleIds) fields.vehicleIds = [...new Set([...fields.vehicleIds, ...before.vehicleIds.filter((v) => !this.seesVehicle(v, reader))])];
    const { state, movement } = updateMovement(this.state, id, fields, this.context(reader.username));
    if (state !== this.state) {
      this.commit(state);
      this.tell({ movement, step: "changed", by: reader.username });
    }
    return this.view(reader);
  }

  async depart(id: string, reader: TransportReader): Promise<TransportBoardView> {
    this.conducted(id, reader);
    const { state, movement } = departMovement(this.state, id, this.context(reader.username));
    this.commit(state);
    this.tell({ movement, step: "departed", by: reader.username });
    return this.view(reader);
  }

  async report(id: string, input: ReportInput, reader: TransportReader): Promise<TransportBoardView> {
    this.conducted(id, reader);
    const { state, movement } = reportMovement(this.state, id, readReport(input), this.context(reader.username));
    this.commit(state);
    this.tell({ movement, step: "reported", by: reader.username });
    return this.view(reader);
  }

  async arrive(id: string, reader: TransportReader): Promise<TransportBoardView> {
    const m = this.movement(id, reader);
    if (!this.receives(m, reader)) throw new TransportSideError(CONDUCTED_BY[sideOf(m)]);
    const { state, movement } = arriveMovement(this.state, id, this.context(reader.username));
    this.commit(state);
    this.tell({ movement, step: "arrived", by: reader.username });
    return this.view(reader);
  }

  /**
   * Celui qui l'attendait le dit arrivé. Un convoi dont personne n'a déclaré le
   * départ est parti quand même, puisqu'il est là.
   */
  received(id: string, by: string): void {
    const ctx = this.context(by);
    const current = this.find(id);
    if (!current) throw new TransportNotFoundError(`Mouvement ${id} introuvable.`);
    const gone = current.status === "planned" ? departMovement(this.state, id, ctx).state : this.state;
    const { state, movement } = arriveMovement(gone, id, ctx);
    this.commit(state);
    this.tell({ movement, step: "arrived", by });
  }

  async cancel(id: string, reason: unknown, reader: TransportReader): Promise<TransportBoardView> {
    this.conducted(id, reader);
    const { state, movement } = cancelMovement(this.state, id, reason, this.context(reader.username));
    this.commit(state);
    this.dropped(movement, reader.username);
    return this.view(reader);
  }

  /** Un convoi annulé rend ce qu'il emportait, et la demande qui l'attendait l'apprend. */
  private dropped(movement: TransportRecord, by: string): void {
    const loads = movement.loads ?? [];
    if (loads.length > 0) this.stock.giveBack(loads.map((l) => l.engagementId), `${movement.label} : ${movement.cancelNote}`, by);
    this.tell({ movement, step: "cancelled", by, note: movement.cancelNote });
  }

  private tell(news: MovementNews): void {
    for (const observer of this.observers) observer(news);
  }

  /** Les mouvements de l'opération qui ne sont ni arrivés ni annulés, avec les entités dont ils emploient les véhicules. */
  pending(incidentId: string): { movement: TransportRecord; holders: { kind: FleetHolderKind; id: string }[] }[] {
    return this.state.movements
      .filter((m) => m.incidentId === incidentId && (m.status === "planned" || m.status === "en_route"))
      .map((movement) => ({ movement, holders: this.holdersOf(movement) }));
  }

  private holdersOf(m: TransportRecord): { kind: FleetHolderKind; id: string }[] {
    return m.vehicleIds.flatMap((id) => this.fleet.find(id) ?? []).map((v) => ({ kind: v.holderKind, id: v.unitId }));
  }

  /** L'opération est close : ce qui n'est pas parti ne partira pas ; ce qui roule arrive (ADR 0061). Rend combien. */
  closeIncident(incidentId: string, reason: string, by: string, only: (m: TransportRecord) => boolean = () => true): number {
    const planned = this.pending(incidentId).filter((p) => p.movement.status === "planned" && only(p.movement));
    if (planned.length === 0) return 0;
    const ctx = this.context(by);
    this.commit(planned.reduce((state, p) => cancelMovement(state, p.movement.id, reason, ctx).state, this.state));
    for (const { movement } of planned) this.dropped(this.find(movement.id)!, by);
    return planned.length;
  }

  /**
   * Un tracé a changé : les convois de l'opération qui suivent un itinéraire se
   * relisent, et ceux qui les conduisent l'apprennent si leur route vient de se
   * fermer devant eux.
   */
  async roadChanged(change: RoadChange): Promise<void> {
    const following = this.state.movements.filter((m) => m.incidentId === change.incidentId && m.routeId !== undefined && (m.status === "planned" || m.status === "en_route"));
    if (following.length === 0) return;
    this.events.changed();
    for (const m of following) {
      const road = this.roads.find(m.incidentId, m.routeId!);
      if (!road) continue;
      const lost = change.closed?.id === road.id;
      const barred = !lost && road.state !== "lifted" && change.bar !== undefined && change.cuts?.(await this.ahead(m, road)) === true;
      if (lost || barred) this.events.roadClosed({ movement: m, holders: this.holdersOf(m), road, ...(barred ? { bar: change.bar } : {}), by: change.by });
    }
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
    const fix = await this.fixOf(m);
    const route = m.routeId ? this.roads.find(m.incidentId, m.routeId) : undefined;
    const open = route !== undefined && route.state !== "lifted" && (m.status === "planned" || m.status === "en_route");
    const whole = open ? this.roads.between(route.id, m.origin.ll, m.destination.ll) : [];
    const reading = observeMovement(m, now, fix, whole);
    const discreet = this.discreet(m, reader);
    return {
      ...(discreet ? this.veiled(strip(m), reading, reader) : strip(m)),
      vehicleIds,
      // Ce qu'il emporte se dit ; de quel parc, seulement à qui voit l'unité.
      ...(m.loads ? { loads: m.loads.map((l) => (reader.seesHolder("unit", l.unitId) ? l : { ...l, engagementId: "", itemId: "", unitId: "", unitName: "" })) } : {}),
      ...reading,
      canConduct: reader.canEdit && reader.conducts(sideOf(m)),
      canReceive: reader.canEdit && this.receives(m, reader),
      discreet,
      ...(route && !discreet ? { route } : {}),
      road: open && !discreet ? drawn([m.origin.ll, ...whole, m.destination.ll]) : [],
      bars: open && !discreet ? this.roads.barring(m.incidentId, this.rest(m, route, reading, whole)) : [],
      incidentTitle: this.incidents.titleOf(m.incidentId) ?? m.incidentId,
      vehicles: vehicleIds.map((id) => {
        const v = this.fleet.find(id);
        return v ? { id, plate: v.plate, kind: v.kind, unitName: v.unitName, found: true } : { id, plate: id, kind: "other", unitName: "", found: false };
      }),
    };
  }

  /**
   * Un convoi militaire qui vient pour des civils se montre : ce qu'il apporte,
   * où il en est, quand il arrive. D'où il part et ce qui le porte restent tus,
   * tant que ses véhicules ne leur sont pas partagés.
   */
  private discreet(m: TransportRecord, reader: TransportReader): boolean {
    return reader.side === "civil" && sideOf(m) === "military" && !this.shared(m, reader);
  }

  private veiled(m: Omit<TransportRecord, "seeded" | "forCivil">, reading: MovementReading, reader: TransportReader): Omit<TransportRecord, "seeded" | "forCivil"> {
    return {
      ...m,
      label: reader.mask(m.label),
      means: "",
      cargo: reader.mask(m.cargo),
      note: reader.mask(m.note),
      cancelNote: reader.mask(m.cancelNote),
      routeId: undefined,
      origin: { label: "", ll: reading.position?.ll ?? m.destination.ll },
      history: m.history.map((e) => ({ ...e, ...(e.note !== undefined ? { note: reader.mask(e.note) } : {}) })),
    };
  }

  private async fixOf(m: TransportRecord) {
    return m.status === "en_route" && m.vehicleIds.length > 0 ? this.trackers.lastFix(m.vehicleIds) : null;
  }

  /** Ce qui lui reste à faire de l'itinéraire. Une position estimée ne prouve pas qu'il a dépassé un barrage : tout le trajet compte. */
  private rest(m: TransportRecord, road: TracedRoad, reading: MovementReading, whole: [number, number][]): [number, number][] {
    const at = reading.position;
    return at && at.source !== "estimate" ? this.roads.between(road.id, at.ll, m.destination.ll) : whole;
  }

  private async ahead(m: TransportRecord, road: TracedRoad): Promise<[number, number][]> {
    const whole = this.roads.between(road.id, m.origin.ll, m.destination.ll);
    return this.rest(m, road, observeMovement(m, this.clock.now(), await this.fixOf(m), whole), whole);
  }

  /** L'itinéraire est tracé pour cette opération, et il est ouvert ou prévu. */
  private checkRoute(routeId: string | undefined, incidentId: string): void {
    if (!routeId) return;
    const road = this.roads.find(incidentId, routeId);
    if (!road) throw new TransportValidationError("Cet itinéraire n'est pas tracé pour cette opération.");
    if (road.state === "lifted") throw new TransportValidationError(`« ${road.name} » est fermé : choisissez un autre itinéraire.`);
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

  /** Le mouvement, que ce compte conduit. */
  private conducted(id: string, reader: TransportReader): TransportRecord {
    const m = this.movement(id, reader);
    if (!reader.conducts(sideOf(m))) throw new TransportSideError(CONDUCTED_BY[sideOf(m)]);
    return m;
  }

  /** Il le conduit, ou le convoi vient pour les siens. */
  private receives(m: TransportRecord, reader: TransportReader): boolean {
    return reader.conducts(sideOf(m)) || (reader.side === "civil" && m.forCivil === true);
  }

  /**
   * Un militaire lit tous les mouvements de l'incident ; un civil ceux de son
   * côté, ceux qui répondent à une demande civile, et les convois militaires
   * dont il voit chaque véhicule (leur unité lui a été partagée).
   */
  private reads(m: TransportRecord, reader: TransportReader): boolean {
    if (!reader.sees(m.incidentId)) return false;
    return reader.side === "military" || m.side === "civil" || m.forCivil === true || this.shared(m, reader);
  }

  private shared(m: TransportRecord, reader: TransportReader): boolean {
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

  private context(username: string): TransportContext {
    return { at: this.clock.now().toISOString(), actor: { username, name: this.directory.nameOf(username) } };
  }

  private commit(state: TransportState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }
}
