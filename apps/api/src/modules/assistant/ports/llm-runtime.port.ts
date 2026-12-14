// ============================================================================
// IRIS — port du runtime de langage (Ollama, vLLM ou tout serveur compatible)
//
// Le service ne sait pas à quel logiciel il parle : il demande une liste de
// modèles, une réponse, ou une réponse au fil de l'eau. Les adaptateurs
// (`infrastructure/`) traduisent vers Ollama ou vers l'API compatible OpenAI.
// Seul le serveur IRIS joint le runtime : son adresse et sa clé éventuelle ne
// quittent jamais la station.
// ============================================================================

import type { ModelMessage } from "@/modules/assistant/domain/tasks";

export const LLM_RUNTIME = Symbol("LLM_RUNTIME");

/** Famille de runtime. `off` : assistant coupé par la configuration (`LLM_URL=off`). */
export type RuntimeKind = "ollama" | "openai" | "off";

export interface RuntimeModel {
  name: string;
  /** Taille sur disque, quand le runtime la donne. */
  sizeBytes?: number;
}

/** Mesures rendues par le runtime : ce qui a vraiment coûté, pas une estimation. */
export interface RuntimeStats {
  /** Jetons du prompt réellement évalués (0 si le préfixe était en cache). */
  promptTokens: number;
  promptSec: number;
  outputTokens: number;
  outputSec: number;
}

export interface RuntimeChatRequest {
  model: string;
  messages: ModelMessage[];
  temperature: number;
  maxTokens: number;
  signal: AbortSignal;
}

export interface RuntimeChatResult {
  ok: boolean;
  text: string;
  error?: string;
  /** L'appel a été interrompu (délai, opérateur prioritaire, client parti). */
  aborted?: boolean;
  /** Le modèle demandé n'est pas installé sur le runtime. */
  modelMissing?: boolean;
  stats?: RuntimeStats;
}

export interface LlmRuntime {
  readonly kind: RuntimeKind;
  /** Nom lisible (« Ollama », « Serveur compatible OpenAI »). */
  readonly label: string;
  /** Adresse du runtime, pour l'administrateur seulement. */
  readonly endpoint: string;
  /** Modèles installés ; `null` si le runtime ne répond pas. */
  listModels(signal: AbortSignal): Promise<RuntimeModel[] | null>;
  /** Une réponse complète. */
  chat(req: RuntimeChatRequest): Promise<RuntimeChatResult>;
  /** Une réponse au fil de l'eau : `onDelta` reçoit chaque fragment de texte. */
  stream(req: RuntimeChatRequest, onDelta: (delta: string) => void): Promise<RuntimeChatResult>;
  /** Charge le modèle et met la consigne en cache, sans rien produire d'utile. */
  warm(model: string, systemPrompt: string, signal: AbortSignal): Promise<void>;
}
