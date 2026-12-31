// ============================================================================
// IRIS — cas d'usage de la file du répartiteur
//
// Lire la file, y inscrire un besoin, le servir en engageant une unité, ou
// l'annuler. L'auteur de chaque geste est le compte de la session (nom relu
// dans le registre des comptes), l'heure est celle du serveur : rien de cela
// ne vient du corps de la requête.
//
// Servir un besoin émet un ordre vers l'unité par la boucle des missions, puis
// marque le besoin servi : les deux ou rien. Si l'ordre tombe ensuite (refusé,
// annulé), le besoin revient dans la file (`orderDropped`).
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
  assertOpen,
  cancelNeed,
  compareNeeds,
  createNeed,
  reasonOf,
  removeIncidentNeeds,
  reopenNeed,
  serveNeed,
  type DispatchNeed,
  type DispatchState,
  type NeedActor,
  type NeedEntity,
  type NeedReopenCause,
  type NeedSide,
  type NewNeedInput,
} from "@/modules/dispatch/domain/needs";
import {
  DISPATCH_CLOCK,
  DISPATCH_DIRECTORY,
  DISPATCH_EVENTS,
  DISPATCH_INCIDENTS,
  DISPATCH_NOTICES,
  DISPATCH_ORDERS,
  DISPATCH_STORE,
  DISPATCH_UNITS,
  type DispatchClock,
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

/** Un besoin tel que l'écran le reçoit : sans le marqueur de démonstration, avec la nature de son incident. */
export type NeedView = Omit<DispatchNeed, "seeded"> & {
  /** Nature de l'incident (séisme, crue…), d'où la recommandation tire les capacités attendues. */
  incidentType: string;
};

/** Ce que l'écran reçoit. */
export interface DispatchBoardView {
  /** Les besoins des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui sont sortis de la file. */
  needs: NeedView[];
  /** Le compte peut inscrire un besoin (`dispatch:create`). */
  canCreate: boolean;
  /** Le compte peut annuler tout besoin qu'il voit (`dispatch:update`) ; à défaut, seulement les siens. */
  canEdit: boolean;
  /** Le compte peut servir un besoin, c'est-à-dire affecter une unité à l'incident (`unit_assignments:create`). */
  canEngage: boolean;
}

/** Les demandes d'une entité, telles que son responsable les suit. */
export interface EntityRequestsView {
  /** L'entité qui demande. */
  entity: NeedEntity;
  /** À qui elle demande : le PC FAR et le COIA pour une entité militaire, le PC opérationnel pour une entité civile. */
  to: NeedSide;
  /** Ses demandes : celles qui attendent d'abord, puis les réponses, la plus récente en tête. */
  requests: NeedView[];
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
  /** Pourquoi ce compte n'affecte pas cette unité ; `null` s'il le peut (`unit-assignment.ts`). */
  mayNotAssign: (unitId: string) => string | null;
  seesUnit(unitId: string): boolean;
  issuer: OrderIssuer;
  rights: DispatchRights;
  sees(incidentId: string): boolean;
}

/** Un responsable : il demande au nom de son entité, à l'endroit où elle se trouve, et ne lit que ses demandes. */
export interface EntityReader extends DispatchReader {
  entity: NeedEntity;
  /** Où se trouve l'entité ; à défaut, le besoin se sert au point de l'incident. */
  point?: [number, number];
}

/** Engager une unité pour un besoin. */
export interface ServeNeedInput {
  unitId: unknown;
  reason: unknown;
  etaMin?: unknown;
}

/** Ce que devient l'unité qui sert, pour un lecteur qui ne la voit pas. */
const HIDDEN_UNIT = { unitId: "", unitName: "", missionId: "" } as const;
const needId = (n: number) => `REQ-${n}`;
/** Longueur d'objet d'une mission (boucle des missions). */
const ORDER_LABEL_CHARS = 200;
/** Délai d'arrivée annoncé, au plus une semaine. */
const MAX_ETA_MIN = 7 * 24 * 60;
/** L'auteur d'une transition sans compte (annulation en cascade). */
const SYSTEM: NeedActor = { username: "système", name: "Système" };

const ownedBy = (need: DispatchNeed, { entity }: EntityReader) => need.entity?.kind === entity.kind && need.entity.id === entity.id;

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
    return { entity: reader.entity, to: reader.side, requests: this.shown((n) => ownedBy(n, reader), reader) };
  }

  private shown(keep: (need: DispatchNeed) => boolean, reader: DispatchReader): NeedView[] {
    return this.state.needs
      .filter(keep)
      .sort(compareNeeds)
      .map(({ seeded: _seeded, ...n }) => ({
        ...n,
        target: [n.target[0], n.target[1]] as [number, number],
        // L'unité qui sert se tait si le lecteur ne la voit pas ; qu'elle serve, il le sait.
        served: n.served ? { ...n.served, ...(reader.seesUnit(n.served.unitId) ? {} : HIDDEN_UNIT) } : null,
        history: n.history.map(({ unitId, ...e }) => ({ ...e, ...(unitId && reader.seesUnit(unitId) ? { unitId } : {}) })),
        incidentType: this.incidents.find(n.incidentId)?.type ?? "",
      }));
  }

  create(input: NewNeedInput, reader: DispatchReader): DispatchBoardView {
    this.inscribe(input, reader);
    return this.view(reader);
  }

  /**
   * Un responsable demande au nom de son entité. À qui, il ne le choisit pas :
   * une entité militaire s'adresse au PC FAR, une entité civile au PC
   * opérationnel, qui sont les seuls à pouvoir la servir.
   */
  ask(input: Omit<NewNeedInput, "to" | "target">, reader: EntityReader): EntityRequestsView {
    this.inscribe({ ...input, to: reader.side, ...(reader.point ? { target: reader.point } : {}) }, reader, reader.entity);
    return this.requests(reader);
  }

  /** Le responsable retire une demande de son entité, la sienne ou celle de son prédécesseur au poste. */
  withdraw(id: string, note: unknown, reader: EntityReader): EntityRequestsView {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !ownedBy(need, reader)) throw new NeedNotFoundError(`Demande ${id} introuvable.`);
    this.commit(cancelNeed(this.state, id, note, this.actor(reader.username), this.at()));
    return this.requests(reader);
  }

  private inscribe(input: NewNeedInput, reader: DispatchReader, entity?: NeedEntity): void {
    const incidentId = typeof input.incidentId === "string" ? input.incidentId.trim() : "";
    // Inconnu ou hors de portée : la même réponse, pour ne rien apprendre au
    // compte d'une opération qu'il ne voit pas.
    const incident = incidentId ? this.incidents.find(incidentId) : undefined;
    if (incidentId && (!incident || !reader.sees(incidentId))) throw new NeedNotFoundError(`Incident ${incidentId} inconnu.`);
    const next = createNeed(
      this.state,
      { ...input, incidentId },
      incident?.point ?? [0, 0],
      { ...this.actor(reader.username), side: reader.side, ...(entity ? { entity } : {}) },
      this.at(),
      needId(this.state.seq + 1),
    );
    this.commit({ ...next, seq: this.state.seq + 1 });
    this.notices.requested(next.needs[next.needs.length - 1]);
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

    this.serving.add(id);
    try {
      if (await this.orders.engaged(unitId)) throw new NeedStateError(`L'unité ${unitName || unitId} est déjà engagée.`);
      const missionId = await this.orders.issue({
        incidentId: need.incidentId,
        unitId,
        label: `${unitName || unitId} — ${need.id} · ${reason}`.slice(0, ORDER_LABEL_CHARS),
        note: `Besoin ${need.id} : ${need.label}`,
        ...(etaMin !== undefined ? { etaMin } : {}),
        from: reader.issuer,
      });
      this.commit(serveNeed(this.state, id, { unitId, unitName: unitName || unitId, missionId, reason }, this.actor(reader.username), this.at()));
      // Une demande civile servie par une unité militaire : celui qui l'attend doit la voir venir.
      if (need.from === "civil" && (this.units.sideOf(unitId) ?? "military") === "military") this.units.share(need.incidentId, unitId, reader.username);
      this.answer(need, reader, { outcome: "served", unitName: unitName || unitId });
    } finally {
      this.serving.delete(id);
    }
    return this.view(reader);
  }

  cancel(id: string, note: unknown, reader: DispatchReader): DispatchBoardView {
    const need = this.visible(id, reader);
    if (!reader.rights.canEdit && need.by !== reader.username) {
      throw new NeedOwnerError(`Le besoin ${id} a été inscrit par ${need.byName || need.by} : lui seul, ou la conduite, le retire.`);
    }
    // On retire une demande de son côté, on refuse une demande qu'on reçoit ; une affaire entre civils ne regarde pas le PC FAR.
    if (need.by !== reader.username && need.from !== reader.side && need.to !== reader.side) {
      throw new NeedOwnerError(`Le besoin ${id} est une demande faite au PC opérationnel : c'est lui qui y répond.`);
    }
    this.commit(cancelNeed(this.state, id, note, this.actor(reader.username), this.at()));
    this.answer(need, reader, { outcome: "refused", note: reasonOf(note, "Motif de l'annulation") });
    return this.view(reader);
  }

  /**
   * L'ordre `missionId` est tombé (refusé par l'unité, annulé par son
   * émetteur) : le besoin qu'il servait revient dans la file. Rend `true` si
   * un besoin est revenu.
   */
  orderDropped(missionId: string, cause: NeedReopenCause, note: string, by?: string): boolean {
    const actor = by && by !== SYSTEM.username ? this.actor(by) : SYSTEM;
    const next = reopenNeed(this.state, missionId, cause, note, actor, this.at());
    if (next === this.state) return false;
    this.commit(next);
    return true;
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
  private visible(id: string, reader: DispatchReader): DispatchState["needs"][number] {
    const need = this.state.needs.find((n) => n.id === id);
    if (!need || !this.reads(need, reader)) throw new NeedNotFoundError(`Besoin ${id} introuvable.`);
    return need;
  }

  /** L'incident est dans la portée du compte, et la demande vient de son côté ou lui est adressée. */
  private reads(need: DispatchState["needs"][number], reader: DispatchReader): boolean {
    return reader.sees(need.incidentId) && (reader.side === "military" || need.from === "civil" || need.to === "civil");
  }

  /** Prévient l'auteur, sauf s'il se répond à lui-même. */
  private answer(need: DispatchState["needs"][number], reader: DispatchReader, answer: NeedAnswer): void {
    if (need.by !== reader.username) this.notices.answered(need, answer);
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
