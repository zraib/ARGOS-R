// ============================================================================
// IRIS — erreurs de l'assistant (traduites en codes HTTP par le contrôleur)
// ============================================================================

export type AssistantErrorCode =
  /** La demande est mal formée (messages, tailles, réglage invalide). */
  | "invalid"
  /** Le compte a déjà le nombre maximal de demandes en cours. */
  | "busy";

export class AssistantError extends Error {
  constructor(
    readonly code: AssistantErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AssistantError";
  }
}
