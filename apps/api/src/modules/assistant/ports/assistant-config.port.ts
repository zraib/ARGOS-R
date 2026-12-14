// ============================================================================
// IRIS — configuration de l'assistant lue au démarrage (variables LLM_*)
// ============================================================================

export const ASSISTANT_CONFIG = Symbol("ASSISTANT_CONFIG");

export interface AssistantConfig {
  /** Modèle par défaut (`LLM_MODEL`), tant que l'administrateur n'en a pas choisi un. */
  defaultModel: string;
  /** Délai maximal d'une réponse, en millisecondes (`LLM_TIMEOUT_MS`). */
  timeoutMs: number;
  /** Demandes simultanées par compte. */
  perUserConcurrency: number;
}
