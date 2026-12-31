// ============================================================================
// IRIS — port des unités
//
// Un bon va à une unité du registre, pas à un nom écrit à la main : c'est elle
// que son responsable retrouve dans son espace.
// ============================================================================

/** De quel côté est l'unité : la logistique militaire ne donne pas de travail à la Protection civile. */
export type OrderSide = "military" | "civil";

export interface OrderUnit {
  name: string;
  side: OrderSide;
  /** La Gendarmerie Royale garde sa hiérarchie : on ne lui donne pas un travail, elle le demande. */
  requestsOnly: boolean;
}

export interface OrderUnits {
  find(unitId: string): OrderUnit | undefined;
}

export const ORDER_UNITS = Symbol("ORDER_UNITS");
