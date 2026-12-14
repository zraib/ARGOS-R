// ============================================================================
// IRIS — ce que l'API rend de l'assistant (contrat des réponses)
// ============================================================================

import type { AssistantLang } from "@/modules/assistant/domain/prompts";

/** Famille du runtime de langage de la station. */
export type AssistantProvider = "ollama" | "openai" | "off";

/** Mesures du runtime pour une réponse. */
export interface AssistantStats {
  /** Jetons du prompt réellement évalués (0 si le préfixe était en cache). */
  promptTokens: number;
  promptSec: number;
  outputTokens: number;
  outputSec: number;
}

/** État de l'assistant, tel qu'un poste a besoin de le connaître. */
export interface AssistantStatus {
  /** L'assistant est configuré sur la station (`LLM_URL` n'est pas `off`). */
  enabled: boolean;
  provider: AssistantProvider;
  /** Nom lisible du runtime. */
  providerLabel: string;
  /** Le runtime répond. */
  online: boolean;
  /** Modèle employé pour les réponses. */
  model: string;
  /** Modèle choisi par l'administrateur (ou `LLM_MODEL`) ; diffère de `model` s'il n'est pas installé. */
  configuredModel: string;
  /** Le modèle choisi n'est pas installé : un autre le remplace. */
  modelFallback: boolean;
  /** Le compte peut choisir son propre modèle parmi ceux installés. */
  canChooseModel: boolean;
  /** Le compte peut changer les réglages de la station. */
  canConfigure: boolean;
  /** Horodatage de la vérification (ISO 8601). */
  checkedAt: string;
}

/** Un modèle installé sur le runtime. */
export interface AssistantModel {
  name: string;
  /** Taille sur disque, en octets, quand le runtime la donne. */
  sizeBytes?: number;
}

export interface AssistantModelList {
  /** Le runtime a répondu ; sinon la liste est vide faute de pouvoir la lire. */
  online: boolean;
  models: AssistantModel[];
}

/** Réglages de la station, vus par l'administrateur. */
export interface AssistantSettingsView {
  provider: AssistantProvider;
  providerLabel: string;
  /** Adresse du runtime vue depuis l'API (`LLM_URL`), fixée sur la station. */
  endpoint: string;
  /** Modèle choisi ; vide = `defaultModel`. */
  model: string;
  /** Modèle par défaut de la station (`LLM_MODEL`). */
  defaultModel: string;
  temperature: number;
  /** Consigne du Copilot choisie par l'administrateur ; vide = celle d'IRIS. */
  systemPrompt: string;
  /** La consigne d'IRIS, pour la montrer ou repartir d'elle. */
  defaultSystemPrompt: string;
  /** Délai maximal d'une réponse, en millisecondes (`LLM_TIMEOUT_MS`). */
  timeoutMs: number;
  updatedAt?: string;
  updatedBy?: string;
}

/** Réponse complète à une tâche (brouillon, synthèse, justification). */
export interface AssistantAnswer {
  ok: boolean;
  /** Texte du modèle ; vide quand `ok` est faux. */
  text: string;
  model: string;
  /** Motif de l'échec (runtime injoignable, délai, réponse vide…). */
  error?: string;
  stats?: AssistantStats;
  durationMs: number;
}

/**
 * Un événement du flux du Copilot (une ligne NDJSON de `POST /assistant/copilot`).
 *
 *  - `start`   : le modèle employé ; le texte suit ;
 *  - `token`   : un fragment du texte, à ajouter aux précédents ;
 *  - `refused` : la question a été refusée par la garde, sans appel au modèle ;
 *  - `done`    : fin normale, avec les mesures ;
 *  - `error`   : fin sur un échec (le texte déjà reçu n'est pas une réponse complète).
 */
export type AssistantStreamEvent =
  | { type: "start"; model: string }
  | { type: "token"; text: string }
  | { type: "refused"; text: string }
  | { type: "done"; model: string; durationMs: number; stats?: AssistantStats }
  | { type: "error"; model: string; error: string; durationMs: number; timeout?: boolean };

/** Langue demandée pour la réponse du Copilot. */
export type { AssistantLang };
