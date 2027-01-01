// ============================================================================
// ARGOS — OrderService : cas d'usage des bons de travail
//
// COUCHE APPLICATIVE. Orchestre le domaine et les ports ; ne contient aucune
// règle métier (elles sont dans l'agrégat `WorkOrder`) et aucun détail
// technique (ils sont dans `infrastructure/`).
//
// ─── Inversion des dépendances, strictement ─────────────────────────────────
// Les seuls imports de ce fichier sont : le domaine, les ports, et `@Injectable`
// / `@Inject` de NestJS (annotations du conteneur, pas une dépendance métier).
// AUCUN import de `drizzle-orm`, `pg`, `node:fs`, d'un DTO HTTP ou d'un dépôt
// concret. Ce service ignore jusqu'à l'existence d'une base de données : il
// connaît un `OrderRepository`, c'est-à-dire une promesse de comportement.
//
// Conséquences pratiques :
//   • basculer mémoire → PostgreSQL ne touche pas une ligne de ce fichier,
//     seulement la racine de composition (`orders.module.ts`) ;
//   • les tests unitaires (`order.service.spec.ts`) tournent sans base, sans
//     Docker et sans NestJS, avec un faux dépôt de vingt lignes ;
//   • la règle est vérifiée automatiquement par un test d'architecture qui
//     échoue si un import interdit apparaît ici.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  isLate,
  WorkOrder,
  type NewOrderProps,
  type OrderPatch,
  type OrderPriority,
  type OrderSnapshot,
  type OrderStatus,
} from "@/modules/orders/domain/order";
import { OrderNotFoundError, OrderOverlapError, OrderRightError, OrderValidationError } from "@/modules/orders/domain/order-errors";
import { CLOCK, type Clock } from "@/modules/orders/ports/clock.port";
import { ORDER_ID_GENERATOR, type OrderIdGenerator } from "@/modules/orders/ports/order-id.port";
import {
  ORDER_EVENT_PUBLISHER,
  type OrderEvent,
  type OrderEventPublisher,
} from "@/modules/orders/ports/order-events.port";
import {
  ORDER_REPOSITORY,
  type OrderQuery,
  type OrderRepository,
} from "@/modules/orders/ports/order-repository.port";
import { ORDER_UNITS, type OrderSide, type OrderUnit, type OrderUnits } from "@/modules/orders/ports/order-units.port";

/** Celui qui lit ou agit : une logistique et les côtés qu'elle sert, ou le responsable d'une unité, qui ne voit que la sienne. */
export type OrderActor = { username: string } & ({ desk: "logistics"; sides: readonly OrderSide[] } | { desk: "unit"; unitId: string | undefined });

/** Entrée du cas d'usage « ouvrir un bon de travail ». */
export interface CreateOrderInput {
  subject: string;
  unitId: string;
  priority: OrderPriority;
  sla: string;
  assignee?: string;
  incidentId?: string;
  /** La fiche de dommage que le travail remet en état : celui qui l'ouvre l'a vérifiée. */
  damageId?: string;
}

/** Entrée du cas d'usage « corriger un bon de travail ». */
export type AmendOrderInput = Partial<Pick<NewOrderProps, "subject" | "unitId" | "priority" | "sla" | "incidentId">>;

/** Indicateurs agrégés alimentant les tuiles de l'écran « Bons de travail ». */
export interface OrderSummary {
  total: number;
  /** Bons ni terminés, ni vérifiés, ni annulés. */
  open: number;
  inProgress: number;
  /** Bons dont l'échéance est passée sans que le travail soit fini. */
  overdue: number;
  byStatus: Record<OrderStatus, number>;
}

@Injectable()
export class OrderService {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ORDER_ID_GENERATOR) private readonly ids: OrderIdGenerator,
    @Inject(ORDER_EVENT_PUBLISHER) private readonly events: OrderEventPublisher,
    @Inject(ORDER_UNITS) private readonly units: OrderUnits,
  ) {}

  /** Liste les bons que cet acteur suit, selon les critères. */
  async list(actor: OrderActor, query: OrderQuery = {}): Promise<OrderSnapshot[]> {
    return (await this.orders.findAll(query)).filter((o) => this.follows(actor, o));
  }

  /** Récupère un bon ; introuvable s'il n'existe pas, ou s'il ne le regarde pas. */
  async getById(id: string, actor: OrderActor): Promise<OrderSnapshot> {
    const found = await this.orders.findById(id);
    if (!found || !this.follows(actor, found)) throw new OrderNotFoundError(id);
    return found;
  }

  /** Ouvre un bon : donné par la logistique, ou demandé par l'unité pour elle-même. */
  async create(input: CreateOrderInput, actor: OrderActor): Promise<OrderSnapshot> {
    const unit = this.unitFor(input.unitId, actor);
    if (input.damageId) {
      const running = (await this.repairs()).find((o) => o.damageId === input.damageId && o.status !== "verified");
      if (running) throw new OrderOverlapError(running.id);
    }
    const id = await this.ids.next();
    const order = WorkOrder.open({ ...input, id, unit: unit.name, openedBy: actor.username, desk: actor.desk }, this.clock.now());
    return this.commit(order, "order.created", actor.username);
  }

  /** Désigne l'exécutant d'un bon. */
  async assign(id: string, assignee: string, actor: OrderActor): Promise<OrderSnapshot> {
    const { order, before } = await this.load(id, actor);
    order.assignTo(assignee, this.clock.now());
    return this.commit(order, "order.assigned", actor.username, before);
  }

  /** Fait avancer un bon dans son cycle de vie ; le renvoyer en exécution demande de dire pourquoi. */
  async changeStatus(id: string, next: OrderStatus, actor: OrderActor, note?: string): Promise<OrderSnapshot> {
    const { order, before } = await this.load(id, actor);
    order.moveTo(next, this.clock.now(), actor.desk, note);
    return this.commit(order, "order.status_changed", actor.username, before);
  }

  /** Annule un bon en conservant le motif. */
  async cancel(id: string, reason: string, actor: OrderActor): Promise<OrderSnapshot> {
    const { order, before } = await this.load(id, actor);
    order.cancel(reason, this.clock.now(), actor.desk);
    return this.commit(order, "order.cancelled", actor.username, before);
  }

  /** Corrige les données descriptives d'un bon. */
  async amend(id: string, patch: AmendOrderInput, actor: OrderActor): Promise<OrderSnapshot> {
    const { order, before } = await this.load(id, actor);
    const { unitId, ...rest } = patch;
    const moved: OrderPatch = unitId !== undefined && unitId !== before.unitId ? { unitId, unit: this.unitFor(unitId, actor).name } : {};
    order.amend({ ...rest, ...moved }, this.clock.now(), actor.desk);
    return this.commit(order, "order.amended", actor.username, before);
  }

  /** Indicateurs de pilotage calculés sur les bons que cet acteur suit. */
  async summary(actor: OrderActor): Promise<OrderSummary> {
    const all = await this.list(actor);
    const now = this.clock.now();
    const byStatus = {
      requested: 0, approved: 0, assigned: 0, inprogress: 0, done: 0, verified: 0, cancelled: 0,
    } satisfies Record<OrderStatus, number>;
    for (const o of all) byStatus[o.status] += 1;
    return {
      total: all.length,
      open: all.length - byStatus.done - byStatus.verified - byStatus.cancelled,
      inProgress: byStatus.inprogress,
      overdue: all.filter((o) => isLate(o, now)).length,
      byStatus,
    };
  }

  /** Signale, une fois par échéance, chaque bon dont l'heure vient de passer. */
  async alertLate(): Promise<number> {
    const now = this.clock.now();
    const late = (await this.orders.findAll()).filter((o) => !o.lateAlertedAt && isLate(o, now));
    for (const o of late) {
      const order = WorkOrder.restore(o);
      order.noteLate(now);
      await this.commit(order, "order.late", undefined, o);
    }
    return late.length;
  }

  /** Les travaux qui remettent en état un dommage, le plus récent d'abord ; un bon annulé ne répare rien. */
  async repairs(): Promise<OrderSnapshot[]> {
    return (await this.orders.findAll()).filter((o) => o.damageId && o.status !== "cancelled");
  }

  /** Les bons qu'une opération tient encore ; `side` : ceux des unités de ce côté. */
  async openOn(incidentId: string, side?: OrderSide): Promise<{ order: OrderSnapshot; side: OrderSide }[]> {
    const open = (await this.orders.findAll({ incidentId })).filter((o) => o.status !== "verified" && o.status !== "cancelled");
    return open.map((order) => ({ order, side: this.sideOf(order) })).filter((x) => !side || x.side === side);
  }

  /** L'opération se ferme : le travail commandé pour elle s'arrête, celui qui est rendu reste à vérifier. */
  async closeIncident(incidentId: string, reason: string, by: string, side?: OrderSide): Promise<number> {
    const running = (await this.openOn(incidentId, side)).filter(({ order }) => order.status !== "done");
    for (const { order: before } of running) {
      const order = WorkOrder.restore(before);
      order.cancel(reason, this.clock.now());
      await this.commit(order, "order.cancelled", by, before);
    }
    return running.length;
  }

  private sideOf(order: OrderSnapshot): OrderSide {
    return (order.unitId ? this.units.find(order.unitId)?.side : undefined) ?? "military";
  }

  private follows(actor: OrderActor, order: OrderSnapshot): boolean {
    if (actor.desk === "unit") return !!actor.unitId && order.unitId === actor.unitId;
    return actor.sides.includes(this.sideOf(order));
  }

  /** L'unité à qui cet acteur peut confier un travail. */
  private unitFor(unitId: string, actor: OrderActor): OrderUnit {
    const unit = this.units.find(unitId);
    if (actor.desk === "unit") {
      if (!unit || unitId !== actor.unitId) throw new OrderRightError("Vous ouvrez un bon pour votre unité seulement.");
      return unit;
    }
    if (!unit) throw new OrderValidationError(`Unité inconnue : ${unitId}.`);
    if (!actor.sides.includes(unit.side)) {
      throw new OrderRightError(unit.side === "military" ? "Cette unité est militaire : sa logistique est au PC FAR et au PC tactique." : "Cette unité est civile : sa logistique est au PC opérationnel.");
    }
    if (unit.requestsOnly) throw new OrderRightError("La Gendarmerie Royale garde sa hiérarchie : son unité demande un travail, on ne le lui donne pas.");
    return unit;
  }

  private async load(id: string, actor: OrderActor): Promise<{ order: WorkOrder; before: OrderSnapshot }> {
    const before = await this.getById(id, actor);
    return { order: WorkOrder.restore(before), before };
  }

  /**
   * Persiste puis annonce. L'ordre importe : on ne publie que ce qui est
   * écrit. Un échec de diffusion ne doit pas faire échouer la mutation
   * métier — l'adaptateur d'événements est responsable de sa propre
   * robustesse (au pire, l'événement est perdu, pas le bon de travail).
   */
  private async commit(order: WorkOrder, type: OrderEvent["type"], actor: string | undefined, before?: OrderSnapshot): Promise<OrderSnapshot> {
    const snapshot = order.snapshot();
    await this.orders.save(snapshot);
    await this.events.publish({ type, order: snapshot, at: this.clock.now().toISOString(), ...(before ? { before } : {}), ...(actor ? { actor } : {}) });
    return snapshot;
  }
}
