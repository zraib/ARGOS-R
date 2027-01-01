// ============================================================================
// IRIS — cas d'usage de la file du répartiteur
//
// Lire la file, y inscrire un besoin, le servir en engageant une unité, ou
// l'annuler. L'auteur de chaque geste est le compte de la session (nom relu
// dans le registre des comptes), l'heure est celle du serveur : rien de cela
// ne vient du corps de la requête.
//
// Servir un besoin émet un ordre vers l'unité par la boucle des missions, puis
// marque le besoin servi : les deux ou rien. Un convoi peut aussi y répondre
// (ADR 0094). Si l'ordre tombe ensuite (refusé, annulé) ou si le convoi est
// annulé, le besoin revient dans la file (`dropped`) ; l'unité sur place ou le
// convoi reçu, la demande est satisfaite (`arrived`).
//
// Une demande attend à un niveau (`domain/levels.ts`) : il la règle, la refuse
// ou la transmet au-dessus. Sans réponse à temps, IRIS alerte le niveau
// au-dessus (`alertOverdue`), qui peut alors répondre à sa place.
//
// Un besoin appartient à un incident : le compte ne lit et ne touche que les
// besoins des incidents qu'il voit (doctrine de visibilité, que la couche HTTP
// résout en `sees`). Hors de sa portée, un besoin lui est « introuvable ».
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  NEED_LIMITS,
  NeedNotFoundError,
  NeedOwnerError,
  NeedStateError,
  NeedValidationError,
  alertNeed,
  arriveNeed,
  askedSide,
  assertOpen,
  cancelNeed,
  carriedBy,
  compareNeeds,
  createNeed,
  forwardNeed,
  outlastsIncident,
  overdueNeeds,
  reasonOf,
  removeIncidentNeeds,
  reopenNeed,
  serveByConvoy,
  serveNeed,
  settleNeed,
  type DispatchNeed,
  type DispatchState,
  type NeedActor,
  type NeedAssignment,
  type NeedCarrier,
  type NeedConvoy,
  type NeedEntity,
  type NeedHospital,
  type NeedReopenCause,
  type NeedRoute,
  type NeedSide,
  type NewNeedInput,
} from "@/modules/dispatch/domain/needs";
import {
  alertAt,
  answersAt,
  cellOf,
  commandEntry,
  entityEntry,
  levelAbove,
  sideOfLevel,
  type CommandPosts,
  type NeedCell,
  type NeedLevel,
} from "@/modules/dispatch/domain/levels";
import {
  DISPATCH_CLOCK,
  DISPATCH_CONVOYS,
  DISPATCH_DIRECTORY,
  DISPATCH_EVENTS,
  DISPATCH_INCIDENTS,
  DISPATCH_NOTICES,
  DISPATCH_ORDERS,
  DISPATCH_STORE,
  DISPATCH_UNITS,
  type DispatchClock,
  type DispatchConvoys,
  type DispatchDirectory,
  type DispatchEvents,
  type DispatchIncidents,
  type DispatchNotices,
  type DispatchOrders,
  type DispatchStore,
  type DispatchUnits,
  type NeedAnswer,
  type OrderIssuer,
} from "@/modules/dispatch/ports/dispatch.ports";

/** Où en est ce qui sert la demande : pas encore parti, en chemin, arrivé. */
export const SERVICE_STEPS = ["waiting", "moving", "arrived"] as const;
export type ServiceStep = (typeof SERVICE_STEPS)[number];

/** Ce qui sert la demande, et où il en est. */
export type ServiceView = NeedAssignment & { step: ServiceStep };

/** Un besoin tel que l'écran le reçoit : sans le marqueur de démonstration, avec la nature de son incident. */
export type NeedView = Omit<DispatchNeed, "seeded" | "served"> & {
  served: ServiceView | null;
  /** Ce compte l'attendait, et peut dire que le convoi est arrivé. */
  canReceive: boolean;
  /** Nature de l'incident (séisme, crue…), d'où la recommandation tire les capacités attendues. */
  incidentType: string;
  /** La cellule qui la traite à son niveau, selon sa nature. */
  cell: NeedCell;
  /** Quand IRIS alertera le niveau au-dessus si personne ne répond ; `null` si c'est fait, ou si elle n'attend plus. */
  alertAt: string | null;
  /** Ce compte y répond : il la règle, la refuse ou la transmet. */
  canAnswer: boolean;
  /** Ce compte peut la retirer : c'est la sienne, ou celle de son PC. */
  canWithdraw: boolean;
  /** Ce compte peut y affecter une unité. */
  canServe: boolean;
  /** À qui ce compte peut la transmettre ; `null` s'il n'y répond pas, ou si personne n'est au-dessus. */
  forwardTo: NeedLevel | null;
};

/** Ce que l'écran reçoit. */
export interface DispatchBoardView {
  /** Les besoins des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui sont sortis de la file. */
  needs: NeedView[];
  /** Le compte peut inscrire un besoin (`dispatch:create`). */
  canCreate: boolean;
  /** Le compte répond aux besoins de son niveau (`dispatch:update`) ; chaque besoin dit lesquels. */
  canEdit: boolean;
  /** Le compte peut servir un besoin, c'est-à-dire affecter une unité à l'incident (`unit_assignments:create`). */
  canEngage: boolean;
}

/** Les demandes d'une entité, telles que son responsable les suit. */
export interface EntityRequestsView {
  /** L'entité qui demande. */
  entity: NeedEntity;
  /** Son côté : le PC tactique, le PC FAR puis le COIA répondent aux militaires, le PC opérationnel aux civils. */
  to: NeedSide;
  /** L'hôpital de rattachement qui reçoit d'abord ses demandes, pour un hôpital de campagne. */
  hospital?: NeedHospital;
  /** Ses demandes : celles qui attendent d'abord, puis les réponses, la plus récente en tête. */
  requests: NeedView[];
  /** Pour un hôpital : les demandes reçues de ses hôpitaux de campagne, dans le même ordre. */
  received: NeedView[];
}

/** Ce que le compte peut faire ici. */
export interface DispatchRights {
  canCreate: boolean;
  canEdit: boolean;
  canEngage: boolean;
}

/** Le compte qui lit ou agit : son matricule, son côté, son rôle d'émetteur, ses droits, les incidents et les unités qu'il voit. */
export interface DispatchReader {
  username: string;
  /** Un civil ne lit que les demandes faites ou adressées à son côté ; un militaire les lit toutes. */
  side: NeedSide;
  /** Le niveau où ce compte répond ; `all` pour le superadministrateur, `null` pour qui ne fait que lire. */
  level: NeedLevel | "all" | null;
  /** Pourquoi ce compte n'affecte pas cette unité ; `null` s'il le peut (`unit-assignment.ts`). */
  mayNotAssign: (unitId: string) => string | null;
  seesUnit(unitId: string): boolean;
  issuer: OrderIssuer;
  /** Inscrit un convoi pour cette demande, avec les droits du compte ; lève s'il ne le peut pas. */
  sendConvoy(need: DispatchNeed, input: ConvoyInput): NeedConvoy;
  rights: DispatchRights;
  sees(incidentId: string): boolean;
}

/** Un responsable : il demande au nom de son entité, à l'endroit où elle se trouve, et ne lit que ses demandes. */
export interface EntityReader extends DispatchReader {
  entity: NeedEntity;
  /** Où se trouve l'entité ; à défaut, le besoin se sert au point de l'incident. */
  point?: [number, number];
  /** L'hôpital de rattachement d'un hôpital de campagne, et son côté. */
  attached?: NeedHospital & { side: NeedSide };
}

/** Engager une unité pour un besoin. */
export interface ServeNeedInput {
  unitId: unknown;
  reason: unknown;
  etaMin?: unknown;
}

/** Un convoi à inscrire pour une demande : d'où il part, où il va, ce qu'il emporte. Le reste vient de la demande. */
export type ConvoyInput = Record<string, unknown>;

/** Ce que devient l'unité qui sert, pour un lecteur qui ne la voit pas. */
const HIDDEN_UNIT = { unitId: "", unitName: "", missionId: "" } as const;
const needId = (n: number) => `REQ-${n}`;
/** Longueur d'objet d'une mission (boucle des missions). */
const ORDER_LABEL_CHARS = 200;
/** Délai d'arrivée annoncé, au plus une semaine. */
const MAX_ETA_MIN = 7 * 24 * 60;
/** L'auteur d'une transition sans compte (annulation en cascade). */
const SYSTEM: NeedActor = { username: "système", name: "Système" };

const NO_POSTS: CommandPosts = { tactical: false, far: false };
/** Où attend une demande, dit à celui qui voudrait y répondre. */
const WAITS_AT: Record<NeedLevel, string> = {
  hospital: "à l'hôpital de rattachement",
  pct: "au PC tactique",
  far: "au PC FAR",
  coia: "au COIA",
  pco: "au PC opérationnel",
};

/** Ce qui le sert, tel qu'une alerte le nomme. */
const nameOfCarrier = (need: DispatchNeed): string => need.served?.convoy?.label ?? need.served?.unitName ?? "";

const waitsElsewhere = (need: DispatchNeed) => new NeedOwnerError(`Le besoin ${need.id} attend ${WAITS_AT[need.level]} : c'est là qu'on y répond.`);

/** Un hôpital reçoit les demandes de ses hôpitaux de campagne ; il garde celles qu'il a réglées ou transmises. */
const receivedBy = (need: DispatchNeed, { entity }: EntityReader) => entity.kind === "hospital" && need.hospital?.id === entity.id;
/** La sienne, ou celle qu'a inscrite son PC. */
const withdraws = (need: DispatchNeed, reader: DispatchReader) =>
  need.by === reader.username || (reader.rights.canEdit && reader.level !== null && reader.level === need.origin && reader.side === need.from);
const ownedBy = (need: DispatchNeed, { entity }: EntityReader) => need.entity?.kind === entity.kind && need.entity.id === entity.id;

/** Un convoi vient vers celui qui a demandé ; une évacuation s'en éloigne, et il n'est pas là pour la voir arriver. */
const awaited = (n: DispatchNeed): boolean => n.status === "served" && !!n.served?.convoy && !n.served.arrivedAt && n.kind !== "evac";

@Injectable()
export class DispatchService {
  private state: DispatchState;
  /** Besoins dont l'ordre est en cours d'émission : un second engagement attend la fin du premier. */
  private readonly serving = new Set<string>();

  constructor(
    @Inject(DISPATCH_STORE) private readonly store: DispatchStore,
    @Inject(DISPATCH_DIRECTORY) private readonly directory: DispatchDirectory,
    @Inject(DISPATCH_INCIDENTS) private readonly incidents: DispatchIncidents,
    @Inject(DISPATCH_UNITS) private readonly units: DispatchUnits,
    @Inject(DISPATCH_ORDERS) private readonly orders: DispatchOrders,
    @Inject(DISPATCH_CONVOYS) private readonly convoys: DispatchConvoys,
    @Inject(DISPATCH_EVENTS) private readonly events: DispatchEvents,
    @Inject(DISPATCH_NOTICES) private readonly notices: DispatchNotices,
    @Inject(DISPATCH_CLOCK) private readonly clock: DispatchClock,
  ) {
    this.state = store.load();
  }

  view(reader: DispatchReader): DispatchBoardView {
    return { needs: this.shown((n) => this.reads(n, reader), reader), ...reader.rights };
  }

  /** Les demandes de l'entité, celles des incidents clos ou devenus hors de portée comprises : elles restent les siennes. */
  requests(reader: EntityReader): EntityRequestsView {
    return {
      entity: reader.entity,
      to: reader.side,
      ...(reader.attached ? { hospital: { id: reader.attached.id, name: reader.attached.name } } : {}),
      requests: this.shown((n) => ownedBy(n, reader), reader),
      received: this.shown((n) => receivedBy(n, reader), reader),
    };
  }

  private shown(keep: (need: DispatchNeed) => boolean, reader: DispatchReader): NeedView[] {
    return this.state.needs
      .filter(keep)
      .sort(compareNeeds)
      .map(({ seeded: _seeded, ...n }) => ({
        ...n,
        target: [n.target[0], n.target[1]] as [number, number],
        served: n.served ? this.service(n.served, reader) : null,
        history: n.history.map(({ unitId, ...e }) => ({ ...e, ...(unitId && reader.seesUnit(unitId) ? { unitId } : {}) })),
        incidentType: this.incidents.find(n.incidentId)?.type ?? "",
        cell: cellOf(n.kind),
        alertAt: n.status === "open" && n.alertedAt === null ? alertAt(n) : null,
        canAnswer: n.status === "open" && this.answers(n, reader),
        canReceive: awaited(n) && "entity" in reader && ownedBy(n, reader as EntityReader),
        canWithdraw: n.status === "open" && withdraws(n, reader),
        canServe: n.status === "open" && reader.rights.canEngage && this.responds(n, reader),
        forwardTo: n.status === "open" && this.answers(n, reader) ? this.above(n, reader) : null,
      }));
  }

  /** L'unité qui sert se tait si le lecteur ne la voit pas ; qu'elle serve, et où elle en est, il le sait. */
  private service(served: NeedAssignment, reader: DispatchReader): ServiceView {
    const { convoy, unitId, arrivedAt } = served;
    if (!convoy) return { ...served, ...(reader.seesUnit(unitId) ? {} : HIDDEN_UNIT), step: arrivedAt ? "arrived" : "moving" };
    const now = this.convoys.find(convoy.id);
    const step: ServiceStep = arrivedAt ? "arrived" : now?.departed ? "moving" : "waiting";
    return { ...served, convoy: { id: convoy.id, label: now?.label ?? convoy.label }, etaAt: arrivedAt ?? now?.etaAt ?? null, step };
  }

  /**
   * Un PC inscrit un besoin. Aux militaires, il va à celui qui affecte : le PC
   * FAR, ou le COIA tant qu'aucun PC FAR n'est activé ; aux civils, au PC opérationnel.
   */
  create(input: NewNeedInput & { to?: unknown }, reader: DispatchReader): DispatchBoardView {
    const to = askedSide(input.to);
    this.inscribe(input, reader, (posts) => ({
      from: reader.side,
      to,
      level: to === "civil" ? "pco" : commandEntry(posts),
      ...(reader.level && reader.level !== "all" ? { origin: reader.level } : {}),
    }));
    return this.view(reader);
  }

  /**
   * Un responsable demande au nom de son entité. À qui, il ne le choisit pas :
   * un hôpital de campagne passe par son hôpital de rattachement, une entité
   * militaire par le PC tactique, une entité civile par le PC opérationnel.
   */
  ask(input: Omit<NewNeedInput, "target">, reader: EntityReader): EntityRequestsView {
    const { attached, entity, point, side } = reader;
    this.inscribe({ ...input, ...(point ? { target: point } : {}) }, reader, (posts) => {
      const level = entityEntry(side, !!attached, posts);
      return {
        from: side,
        to: sideOfLevel(level, attached?.side ?? side),
        level,
        entity,
        ...(attached ? { hospital: { id: attached.id, name: attached.name } } : {}),
      };
    });
    return this.requests(reader);
  }

  /** Le responsable retire une demande de son entité, la sienne ou celle de son prédécesseur au poste. */
  withdraw(id: string, note: unknown, reader: EntityReader): EntityRequestsView {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !ownedBy(need, reader)) throw new NeedNotFoundError(`Demande ${id} introuvable.`);
    this.commit(cancelNeed(this.state, id, note, this.actor(reader.username), this.at()));
    return this.requests(reader);
  }

  private inscribe(input: NewNeedInput, reader: DispatchReader, route: (posts: CommandPosts) => NeedRoute): void {
    const incidentId = typeof input.incidentId === "string" ? input.incidentId.trim() : "";
    // Inconnu ou hors de portée : la même réponse, pour ne rien apprendre au
    // compte d'une opération qu'il ne voit pas.
    const incident = incidentId ? this.incidents.find(incidentId) : undefined;
    if (incidentId && (!incident || !reader.sees(incidentId))) throw new NeedNotFoundError(`Incident ${incidentId} inconnu.`);
    const next = createNeed(
      this.state,
      { ...input, incidentId },
      incident?.point ?? [0, 0],
      route(incident?.posts ?? NO_POSTS),
      this.actor(reader.username),
      this.at(),
      needId(this.state.seq + 1),
    );
    this.commit({ ...next, seq: this.state.seq + 1 });
    this.notices.requested(next.needs[next.needs.length - 1], reader.username);
  }

  /**
   * Sert un besoin : émet un ordre vers l'unité, puis marque le besoin servi.
   * Tout est vérifié AVANT l'émission (besoin ouvert, motif, unité connue et
   * libre) : un ordre ne part jamais pour un besoin qui ne peut pas le recevoir.
   */
  async serve(id: string, input: ServeNeedInput, reader: DispatchReader): Promise<DispatchBoardView> {
    this.visible(id, reader);
    const need = assertOpen(this.state, id);
    if (this.serving.has(id)) throw new NeedStateError(`Une unité est déjà en cours d'engagement pour le besoin ${id}.`);
    const reason = reasonOf(input.reason, "Motif de l'engagement");
    const etaMin = etaOf(input.etaMin);
    const unitId = typeof input.unitId === "string" ? input.unitId.trim() : "";
    if (!unitId) throw new NeedValidationError("L'unité est requise.");
    const unitName = this.units.nameOf(unitId);
    if (unitName === undefined || !reader.seesUnit(unitId)) throw new NeedNotFoundError(`Unité ${unitId} inconnue.`);
    const refusal = reader.mayNotAssign(unitId);
    if (refusal) throw new NeedOwnerError(refusal);
    if (!this.responds(need, reader)) throw waitsElsewhere(need);

    this.serving.add(id);
    try {
      const missionId = await this.orders.issue({
        incidentId: need.incidentId,
        unitId,
        label: `${unitName || unitId} — ${need.id} · ${reason}`.slice(0, ORDER_LABEL_CHARS),
        note: `Besoin ${need.id} : ${need.label}`,
        ...(etaMin !== undefined ? { etaMin } : {}),
        from: reader.issuer,
        reaches: (incidentId) => reader.sees(incidentId),
      });
      const at = this.at();
      const etaAt = etaMin === undefined ? null : new Date(Date.parse(at) + etaMin * 60_000).toISOString();
      this.commit(serveNeed(this.state, id, { unitId, unitName: unitName || unitId, missionId, reason, etaAt }, this.actor(reader.username), at));
      // Une demande civile servie par une unité militaire : celui qui l'attend doit la voir venir.
      if (need.from === "civil" && (this.units.sideOf(unitId) ?? "military") === "military") this.units.share(need.incidentId, unitId, reader.username);
      this.answer(need, reader, { outcome: "served", unitName: unitName || unitId });
    } finally {
      this.serving.delete(id);
    }
    return this.view(reader);
  }

  /**
   * Répond par un convoi : vivres, matériel, évacuation. Il est inscrit sur
   * l'opération de la demande, et la demande le suit jusqu'à son arrivée.
   */
  sendConvoy(id: string, input: ConvoyInput, reader: DispatchReader): DispatchBoardView {
    this.visible(id, reader);
    const need = assertOpen(this.state, id);
    if (this.serving.has(id)) throw new NeedStateError(`Une unité est déjà en cours d'engagement pour le besoin ${id}.`);
    this.mustAnswer(need, reader);
    const convoy = reader.sendConvoy(need, input);
    this.commit(serveByConvoy(this.state, id, convoy, this.actor(reader.username), this.at()));
    this.answer(need, reader, { outcome: "convoy", by: convoy.label });
    return this.view(reader);
  }

  /** Le responsable qui attendait le convoi le dit arrivé. */
  received(id: string, reader: EntityReader): EntityRequestsView {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !ownedBy(need, reader)) throw new NeedNotFoundError(`Demande ${id} introuvable.`);
    if (need.status !== "served" || !need.served?.convoy) throw new NeedStateError(`Aucun convoi n'est en route pour la demande ${id}.`);
    if (need.served.arrivedAt) throw new NeedStateError(`Le convoi de la demande ${id} est déjà arrivé.`);
    if (!awaited(need)) throw new NeedStateError("Ce convoi emmène des blessés : ceux qui le conduisent disent son arrivée à l'hôpital.");
    this.convoys.received(need.served.convoy.id, reader.username);
    return this.requests(reader);
  }

  /** Retirer la sienne ou celle de son PC, refuser celle à laquelle on répond : l'auteur en est prévenu. */
  cancel(id: string, note: unknown, reader: DispatchReader): DispatchBoardView {
    this.refuse(this.visible(id, reader), note, reader);
    return this.view(reader);
  }

  /** Le niveau transmet au niveau au-dessus, en un clic ; ce qu'il ajoute est facultatif. */
  forward(id: string, note: unknown, reader: DispatchReader): DispatchBoardView {
    this.pass(this.visible(id, reader), note, reader);
    return this.view(reader);
  }

  /** Le niveau règle la demande avec ce qu'il a, sans unité, et dit comment. */
  settle(id: string, note: unknown, reader: DispatchReader): DispatchBoardView {
    this.close(this.visible(id, reader), note, reader);
    return this.view(reader);
  }

  /** L'hôpital de rattachement répond aux demandes de ses hôpitaux de campagne : les mêmes gestes, sur ce qu'il reçoit. */
  answerReceived(id: string, gesture: "settle" | "forward" | "refuse", note: unknown, reader: EntityReader): EntityRequestsView {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !receivedBy(need, reader)) throw new NeedNotFoundError(`Demande ${id} introuvable.`);
    if (gesture === "settle") this.close(need, note, reader);
    else if (gesture === "forward") this.pass(need, note, reader);
    else this.refuse(need, note, reader);
    return this.requests(reader);
  }

  private refuse(need: DispatchNeed, note: unknown, reader: DispatchReader): void {
    // Un besoin sorti de la file dit pourquoi avant de parler de droits.
    assertOpen(this.state, need.id);
    if (!withdraws(need, reader)) this.mustAnswer(need, reader);
    this.commit(cancelNeed(this.state, need.id, note, this.actor(reader.username), this.at()));
    this.answer(need, reader, { outcome: "refused", note: reasonOf(note, "Motif de l'annulation") });
  }

  private close(need: DispatchNeed, note: unknown, reader: DispatchReader): void {
    assertOpen(this.state, need.id);
    this.mustAnswer(need, reader);
    this.commit(settleNeed(this.state, need.id, note, reader.level === "all" ? need.level : (reader.level ?? need.level), this.actor(reader.username), this.at()));
    this.answer(need, reader, { outcome: "settled", note: reasonOf(note, "Ce qui a été fait") });
  }

  private pass(need: DispatchNeed, note: unknown, reader: DispatchReader): void {
    assertOpen(this.state, need.id);
    this.mustAnswer(need, reader);
    const level = this.above(need, reader);
    if (!level) throw new NeedStateError("Personne n'est au-dessus du COIA : il règle cette demande ou la refuse.");
    this.commit(forwardNeed(this.state, need.id, { level, side: sideOfLevel(level, need.to) }, note, this.actor(reader.username), this.at()));
    const passed = this.state.needs.find((n) => n.id === need.id)!;
    this.notices.requested(passed, reader.username);
    this.answer(need, reader, { outcome: "forwarded", level });
  }

  /**
   * Personne n'a répondu à temps : IRIS alerte le niveau au-dessus, une fois.
   * La demande reste où elle est ; ce niveau peut y répondre ou la prendre.
   * Rend le nombre d'alertes parties.
   */
  alertOverdue(): number {
    const at = this.at();
    let next = this.state;
    const alerts: { need: DispatchNeed; level: NeedLevel | null }[] = [];
    for (const need of overdueNeeds(this.state, at)) {
      const incident = this.incidents.find(need.incidentId);
      // Une opération close n'attend plus rien, sauf pour l'abri ou l'hôpital qui reste ouvert après elle.
      if (!incident || (!incident.open && !outlastsIncident(need))) continue;
      const level = levelAbove(need.level, need.from, incident.posts);
      next = alertNeed(next, need.id, level ?? need.level, SYSTEM, at);
      alerts.push({ need, level });
    }
    if (alerts.length === 0) return 0;
    this.commit(next);
    for (const { need, level } of alerts) this.notices.overdue(need, level);
    return alerts.length;
  }

  /**
   * Ce qui servait un besoin n'ira pas (ordre refusé ou annulé, convoi annulé) :
   * il revient dans la file, et celui qui l'attendait l'apprend. Rend `true` si
   * un besoin est revenu.
   */
  dropped(carrier: NeedCarrier, cause: NeedReopenCause, note: string, by?: string): boolean {
    const need = carriedBy(this.state, carrier);
    if (!need || (!outlastsIncident(need) && !this.incidents.find(need.incidentId)?.open)) return false;
    const actor = by && by !== SYSTEM.username ? this.actor(by) : SYSTEM;
    this.commit(reopenNeed(this.state, carrier, cause, note, actor, this.at()));
    this.tellAnswer(need, { outcome: "reopened", by: nameOfCarrier(need) }, actor.username);
    return true;
  }

  /** L'unité est sur place, le convoi est arrivé : la demande est satisfaite, et chacun l'apprend. */
  arrived(carrier: NeedCarrier, by?: string): boolean {
    const need = carriedBy(this.state, carrier);
    if (!need) return false;
    const actor = by && by !== SYSTEM.username ? this.actor(by) : SYSTEM;
    this.commit(arriveNeed(this.state, carrier, actor, this.at()));
    this.tellAnswer(need, { outcome: "arrived", by: nameOfCarrier(need) }, actor.username, need.served?.convoy ? [need.served.by] : []);
    return true;
  }

  /** Un convoi est parti ou son arrivée a bougé : ceux qui l'attendent relisent leur demande. */
  moved(convoyId: string): void {
    if (carriedBy(this.state, { convoyId })) this.events.changed();
  }

  /** Les demandes de l'opération qui attendent encore une réponse. */
  waiting(incidentId: string): { need: DispatchNeed; stays: boolean }[] {
    return this.state.needs.filter((n) => n.incidentId === incidentId && n.status === "open").map((need) => ({ need, stays: outlastsIncident(need) }));
  }

  /** L'opération est close : ce qu'elle demandait pour elle-même est retiré, et chaque demandeur l'apprend (ADR 0061). */
  closeIncident(incidentId: string, note: string, by: string): number {
    const over = this.waiting(incidentId).filter((w) => !w.stays).map((w) => w.need);
    if (over.length === 0) return 0;
    this.commit(over.reduce((state, need) => cancelNeed(state, need.id, note, this.actor(by), this.at()), this.state));
    for (const need of over) this.tellAnswer(need, { outcome: "refused", note }, by);
    return over.length;
  }

  /** Les demandes que les militaires ont à régler, et ce qu'elles deviennent sans PC FAR (ADR 0063). */
  waitingOnFar(incidentId: string): { need: DispatchNeed; stays: boolean }[] {
    return this.state.needs
      .filter((n) => n.incidentId === incidentId && n.status === "open" && sideOfLevel(n.level, "civil") === "military")
      .map((need) => ({ need, stays: need.from === "civil" || outlastsIncident(need) }));
  }

  /** Le PC FAR se retire : ce que ses PC et ses unités demandaient est retiré ; ce qu'un civil ou un site attend passe au COIA. */
  farLeaves(incidentId: string, note: string, by: string): number {
    const waiting = this.waitingOnFar(incidentId);
    const over = waiting.filter((w) => !w.stays).map((w) => w.need);
    const passed = waiting.filter((w) => w.stays && w.need.level !== "coia").map((w) => w.need);
    if (over.length + passed.length === 0) return 0;
    const [actor, at] = [this.actor(by), this.at()];
    const cancelled = over.reduce((state, need) => cancelNeed(state, need.id, note, actor, at), this.state);
    this.commit(passed.reduce((state, need) => forwardNeed(state, need.id, { level: "coia", side: "military" }, note, actor, at), cancelled));
    for (const need of over) this.tellAnswer(need, { outcome: "refused", note }, by);
    for (const { id } of passed) this.notices.requested(this.state.needs.find((n) => n.id === id)!, by);
    return over.length + passed.length;
  }

  /** Un incident est supprimé : ses besoins partent avec lui. Rend le nombre retiré. */
  dropIncident(incidentId: string): number {
    const { state, removed } = removeIncidentNeeds(this.state, incidentId);
    if (removed > 0) this.commit(state);
    return removed;
  }

  /** Des opérateurs ont-ils inscrit des besoins pour cet incident ? (Les besoins d'exemple ne comptent pas.) */
  documents(incidentId: string): boolean {
    return this.state.needs.some((n) => n.incidentId === incidentId && n.seeded !== true);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = NEED_LIMITS;

  /** Le besoin existe et le compte voit son incident ; sinon, introuvable. */
  private visible(id: string, reader: DispatchReader): DispatchNeed {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !this.reads(need, reader)) throw new NeedNotFoundError(`Besoin ${id} introuvable.`);
    return need;
  }

  /** L'incident est dans la portée du compte, et la demande vient de son côté ou lui est adressée. */
  private reads(need: DispatchNeed, reader: DispatchReader): boolean {
    return reader.sees(need.incidentId) && (reader.side === "military" || need.from === "civil" || need.to === "civil");
  }

  /** Prévient l'auteur et ceux qui ont transmis la demande, sauf celui qui répond. */
  private answer(need: DispatchNeed, reader: DispatchReader, answer: NeedAnswer): void {
    this.tellAnswer(need, answer, reader.username);
  }

  private tellAnswer(need: DispatchNeed, answer: NeedAnswer, by: string, also: readonly string[] = []): void {
    const followers = [need.by, ...also, ...need.history.filter((e) => e.kind === "forwarded").map((e) => e.by)];
    const told = [...new Set(followers)].filter((m) => m !== by);
    if (told.length > 0) this.notices.answered(need, answer, told);
  }

  private answers(need: DispatchNeed, reader: DispatchReader): boolean {
    return reader.rights.canEdit && this.responds(need, reader);
  }

  /** Son niveau, ou un niveau au-dessus d'elle ; un hôpital, à celles qu'il reçoit. */
  private responds(need: DispatchNeed, reader: DispatchReader): boolean {
    if (!reader.level) return false;
    if (reader.level === "all") return true;
    if (reader.level === "hospital") return need.level === "hospital" && "entity" in reader && receivedBy(need, reader as EntityReader);
    return answersAt(reader.level, need.level, need.from);
  }

  private mustAnswer(need: DispatchNeed, reader: DispatchReader): void {
    if (!this.answers(need, reader)) throw waitsElsewhere(need);
  }

  /** À qui ce compte transmet la demande : depuis son propre niveau, même s'il répond à la place d'un autre. */
  private above(need: DispatchNeed, reader: DispatchReader): NeedLevel | null {
    const from = reader.level === "all" || reader.level === null || need.level === "hospital" ? need.level : reader.level;
    const posts = this.incidents.find(need.incidentId)?.posts ?? NO_POSTS;
    const level = levelAbove(from, need.from, posts);
    // Celui qui répond à la place de l'hôpital de rattachement ne se transmet rien à lui-même.
    return level && level === reader.level ? levelAbove(level, need.from, posts) : level;
  }

  private actor(username: string): NeedActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: DispatchState): void {
    this.state = next;
    this.store.save(this.state);
    this.events.changed();
  }
}

/** Délai d'arrivée annoncé : un nombre entier de minutes, facultatif. */
function etaOf(input: unknown): number | undefined {
  if (input === undefined || input === null) return undefined;
  if (typeof input !== "number" || !Number.isInteger(input) || input < 0 || input > MAX_ETA_MIN) {
    throw new NeedValidationError(`Délai d'arrivée : un nombre entier de minutes, entre 0 et ${MAX_ETA_MIN}.`);
  }
  return input;
}
