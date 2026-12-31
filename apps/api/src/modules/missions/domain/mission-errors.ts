// ============================================================================
// ARGOS — erreurs de domaine des missions
//
// Erreurs MÉTIER, pas des `HttpException` : le domaine et le service ignorent
// qu'ils sont exposés en HTTP. La traduction en 400/403/404/409 revient à
// l'adaptateur HTTP. Le même service peut donc être piloté par une commande,
// un consommateur de file ou un test.
// ============================================================================

import type { MissionState } from "@/modules/missions/domain/mission";

/** Erreur de base du domaine « missions ». */
export abstract class MissionDomainError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Donnée d'entrée invalide (champ vide, trop long, valeur hors énumération). */
export class MissionValidationError extends MissionDomainError {
  constructor(message: string) {
    super(message);
  }
}

/** L'état d'une mission tel qu'on le dit : un refus ne montre pas le code interne. */
const STATE_WORDS: Record<MissionState, string> = {
  issued: "sans réponse",
  accepted: "reçue",
  in_progress: "en cours",
  declined: "refusée",
  completed: "terminée",
  cancelled: "annulée",
};

/** Transition de cycle de vie interdite par la politique du domaine. */
export class MissionTransitionError extends MissionDomainError {
  constructor(
    readonly from: MissionState,
    readonly to: MissionState,
    message?: string,
  ) {
    super(message ?? `Transition interdite : « ${STATE_WORDS[from]} » → « ${STATE_WORDS[to]} ».`);
  }
}

/**
 * Le demandeur n'est pas la partie habilitée à ce geste.
 *
 * Ce n'est PAS le RBAC (qui dit « ce rôle peut agir sur les missions ») mais
 * la règle de boucle : seul le destinataire accepte ou refuse, seul l'émetteur
 * annule. Une permission ne remplace pas cette règle — un compte habilité ne
 * peut pas accepter à la place de l'unité destinataire.
 */
export class MissionActorError extends MissionDomainError {
  constructor(message: string) {
    super(message);
  }
}

/** L'unité est déjà tenue par un ordre sur lequel ce compte ne tranche pas. */
export class UnitHeldError extends MissionDomainError {
  constructor(message: string) {
    super(message);
  }
}

/** Mission introuvable. */
export class MissionNotFoundError extends MissionDomainError {
  constructor(readonly id: string) {
    super(`Mission introuvable : ${id}.`);
  }
}
