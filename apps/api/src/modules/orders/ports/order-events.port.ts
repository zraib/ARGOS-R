// ============================================================================
// ARGOS — port de publication d'événements
//
// Le service annonce ce qui s'est passé ; il ne décide pas de ce qu'on en
// fait : l'adaptateur prévient l'unité ou la cellule logistique, et fait
// relire les écrans ouverts. Ajouter un canal ne modifie pas le service.
// ============================================================================

import type { OrderSnapshot } from "@/modules/orders/domain/order";

/** Événement métier émis après une mutation réussie. */
export interface OrderEvent {
  type: "order.created" | "order.assigned" | "order.status_changed" | "order.cancelled" | "order.amended" | "order.late";
  order: OrderSnapshot;
  /** Le bon avant le geste ; absent à l'ouverture. */
  before?: OrderSnapshot;
  /** Matricule de celui qui a agi ; absent quand c'est l'heure qui a passé. */
  actor?: string;
  /** Horodatage ISO 8601. */
  at: string;
}

/** Diffuseur d'événements « bons de travail ». */
export interface OrderEventPublisher {
  publish(event: OrderEvent): Promise<void>;
}

export const ORDER_EVENT_PUBLISHER = Symbol("ORDER_EVENT_PUBLISHER");
