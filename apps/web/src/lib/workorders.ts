// ============================================================================
// ARGOS — bons de travail côté écran
//
// Le cycle de vie fait foi CÔTÉ SERVEUR (`apps/api/src/modules/orders/domain`) :
// toute transition interdite y est refusée (409). Cette table ne sert qu'à
// proposer les bons boutons — si elle divergeait, le serveur refuserait le
// geste et l'écran afficherait le refus, sans jamais rien inventer.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

/** Bon de travail tel que `/orders` le renvoie (contrat OpenAPI). */
export type OrderSnapshot = components["schemas"]["OrderSnapshot"];
/** Indicateurs des tuiles (`/orders/summary`). */
export type OrderSummary = components["schemas"]["OrderSummary"];
export type OrderStatus = OrderSnapshot["status"];
export type OrderPriority = OrderSnapshot["priority"];

export const ORDER_PRIORITIES: OrderPriority[] = ["low", "medium", "high", "urgent"];

/** État courant → états atteignables (copie de la politique du domaine). */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  requested: ["approved", "cancelled"],
  approved: ["assigned", "cancelled"],
  assigned: ["inprogress", "cancelled"],
  inprogress: ["done", "cancelled"],
  done: ["verified", "inprogress"],
  verified: [],
  cancelled: [],
};

/** États exigeant un exécutant nommé. */
const NEEDS_ASSIGNEE: OrderStatus[] = ["assigned", "inprogress", "done", "verified"];

/** Étapes suivantes proposables par un bouton (l'annulation a son propre geste, motivé). */
export function nextOrderSteps(status: OrderStatus): OrderStatus[] {
  return NEXT[status].filter((s) => s !== "cancelled");
}

/** Le bon peut-il encore être annulé ? */
export function canCancelOrder(status: OrderStatus): boolean {
  return NEXT[status].includes("cancelled");
}

/** Le bon est-il clos (vérifié ou annulé) ? */
export function isOrderClosed(status: OrderStatus): boolean {
  return NEXT[status].length === 0;
}

/** Passer à `next` exige-t-il un exécutant que le bon n'a pas encore ? */
export function stepNeedsAssignee(order: Pick<OrderSnapshot, "assignee">, next: OrderStatus): boolean {
  return NEEDS_ASSIGNEE.includes(next) && !order.assignee.trim();
}
