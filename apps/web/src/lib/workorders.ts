// ============================================================================
// ARGOS — bons de travail côté écran
//
// Le cycle de vie et les droits font foi CÔTÉ SERVEUR
// (`apps/api/src/modules/orders/domain`) : toute transition interdite y est
// refusée. Cette table ne sert qu'à proposer les bons boutons — si elle
// divergeait, le serveur refuserait le geste et l'écran afficherait le refus.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { assignableSides, isRequested, sideOfUnit } from "@/lib/sides";
import type { Role } from "@/lib/roles";

/** Bon de travail tel que `/orders` le renvoie (contrat OpenAPI). */
export type WorkOrder = components["schemas"]["OrderView"];
/** Indicateurs des tuiles (`/orders/summary`). */
export type OrderSummary = components["schemas"]["OrderSummary"];
export type OrderStatus = WorkOrder["status"];
export type OrderPriority = WorkOrder["priority"];

export const ORDER_PRIORITIES: OrderPriority[] = ["low", "medium", "high", "urgent"];

/** Celui qui agit : la logistique, qui donne et contrôle, ou l'unité, qui exécute (ADR 0066). */
export type OrderDesk = "logistics" | "unit";

/** L'étape suivante ; renvoyer un travail rendu est un geste à part, qui se motive. */
const NEXT: Record<OrderStatus, OrderStatus | null> = {
  requested: "approved",
  approved: "assigned",
  assigned: "inprogress",
  inprogress: "done",
  done: "verified",
  verified: null,
  cancelled: null,
};
const UNIT_STEPS: readonly OrderStatus[] = ["assigned", "inprogress", "done"];
const UNFINISHED: readonly OrderStatus[] = ["requested", "approved", "assigned", "inprogress"];

export const isOrderClosed = (status: OrderStatus): boolean => NEXT[status] === null;

/** Ce que ce compte peut faire d'un bon, à l'étape où il en est. */
export interface OrderActs {
  next: OrderStatus | null;
  sendBack: boolean;
  assign: boolean;
  amend: boolean;
  cancel: boolean;
}

export function orderActs(order: Pick<WorkOrder, "status" | "assignee">, desk: OrderDesk): OrderActs {
  const { status } = order;
  const next = NEXT[status];
  const named = order.assignee.trim() !== "";
  const running = UNFINISHED.includes(status);
  // Une fois approuvé, le bon est à la logistique : l'unité l'exécute, elle ne le réécrit pas.
  const holds = desk === "logistics" || status === "requested";
  return {
    next: next && (desk === "logistics" || UNIT_STEPS.includes(next)) && (named || next === "approved") ? next : null,
    sendBack: desk === "logistics" && status === "done",
    assign: running,
    amend: holds && next !== null,
    cancel: holds && running,
  };
}

/** L'instant de l'échéance ; `null` pour les textes libres d'avant l'ADR 0066. */
export function deadlineOf(sla: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(sla)) return null;
  const at = Date.parse(sla);
  return Number.isNaN(at) ? null : at;
}

/** L'heure est passée, et le travail n'est pas fini. */
export function isLate(order: Pick<WorkOrder, "sla" | "status">, now = Date.now()): boolean {
  const at = deadlineOf(order.sla);
  return at !== null && at < now && UNFINISHED.includes(order.status);
}

/** Ce qui presse d'abord : l'échéance la plus proche, puis le travail à contrôler, puis les bons clos, le plus récent en tête. */
export function byDeadline(a: WorkOrder, b: WorkOrder): number {
  const rank = (o: WorkOrder) => (isOrderClosed(o.status) ? 2 : o.status === "done" ? 1 : 0);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (rank(a) === 2) return b.updatedAt.localeCompare(a.updatedAt);
  return (deadlineOf(a.sla) ?? Infinity) - (deadlineOf(b.sla) ?? Infinity) || a.id.localeCompare(b.id);
}

/** Les unités à qui ce rôle donne un travail : celles de son côté, sauf la Gendarmerie, qui demande les siens. */
export function unitsToOrder<U extends { corps?: string }>(units: readonly U[], role: Role): { given: U[]; /** Il s'en trouve de la Gendarmerie, qu'on ne propose pas. */ asksItself: boolean } {
  const mine = units.filter((u) => assignableSides(role).includes(sideOfUnit(u)));
  const given = mine.filter((u) => !isRequested(u));
  return { given, asksItself: given.length < mine.length };
}
