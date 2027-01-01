// ============================================================================
// ARGOS — erreurs de domaine des bons de travail
//
// Volontairement des erreurs MÉTIER, pas des `HttpException` NestJS : le
// domaine et le service applicatif ignorent qu'ils sont exposés en HTTP. La
// traduction en codes 400/404/409 est le travail de l'adaptateur HTTP
// (http/orders.controller.ts). Le même service peut donc être piloté par une
// commande CLI, un consommateur de file ou un test, sans rien changer.
// ============================================================================

import type { OrderStatus } from "@/modules/orders/domain/order";

/** Erreur de base du domaine « bons de travail ». */
export abstract class OrderDomainError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Donnée d'entrée invalide (champ vide, trop long, valeur hors énumération). */
export class OrderValidationError extends OrderDomainError {
  constructor(message: string) {
    super(message);
  }
}

/** L'état d'un bon tel qu'on le dit : un refus ne montre pas le code interne. */
export const STATUS_WORDS: Record<OrderStatus, string> = {
  requested: "demandé",
  approved: "approuvé",
  assigned: "assigné",
  inprogress: "en cours",
  done: "terminé",
  verified: "vérifié",
  cancelled: "annulé",
};

/** Transition de cycle de vie interdite par la politique du domaine. */
export class OrderTransitionError extends OrderDomainError {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
    message?: string,
  ) {
    super(message ?? `Transition interdite : « ${STATUS_WORDS[from]} » → « ${STATUS_WORDS[to]} ».`);
  }
}

/** Ce lieu a déjà un travail en cours : on n'y envoie pas deux unités sans le savoir. */
export class OrderOverlapError extends OrderDomainError {
  constructor(readonly id: string) {
    super(`Un travail est déjà en cours pour ce lieu : ${id}.`);
  }
}

/** Bon de travail introuvable. */
export class OrderNotFoundError extends OrderDomainError {
  constructor(readonly id: string) {
    super(`Bon de travail introuvable : ${id}.`);
  }
}

/** Le geste existe, mais il revient à quelqu'un d'autre. */
export class OrderRightError extends OrderDomainError {
  constructor(message: string) {
    super(message);
  }
}
