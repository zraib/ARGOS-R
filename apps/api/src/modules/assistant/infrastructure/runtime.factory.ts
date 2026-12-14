// ============================================================================
// IRIS — choix du runtime au démarrage, d'après l'environnement
//
//   LLM_PROVIDER  ollama (défaut) | openai (vLLM et tout serveur compatible)
//   LLM_URL       adresse du runtime vue DEPUIS L'API ; `off` coupe l'assistant.
//                 Défaut : http://127.0.0.1:11434 (Ollama sur la même machine).
//                 Dans Docker : http://host.docker.internal:11434.
//   LLM_API_KEY   clé du runtime compatible OpenAI, s'il en exige une.
//   LLM_MODEL     modèle par défaut tant que l'administrateur n'en choisit pas.
//   LLM_TIMEOUT_MS  délai maximal d'une réponse (défaut 120 000).
//   LLM_CONTEXT   taille de contexte demandée à Ollama (défaut 16 384).
//   LLM_THREADS   fils de calcul demandés à Ollama (défaut : son choix).
// ============================================================================

import type { LlmRuntime } from "@/modules/assistant/ports/llm-runtime.port";
import type { AssistantConfig } from "@/modules/assistant/ports/assistant-config.port";
import { DisabledRuntime } from "@/modules/assistant/infrastructure/disabled.runtime";
import { OllamaRuntime } from "@/modules/assistant/infrastructure/ollama.runtime";
import { OpenAiCompatibleRuntime } from "@/modules/assistant/infrastructure/openai-compatible.runtime";

type Env = Record<string, string | undefined>;

const DEFAULT_URL = "http://127.0.0.1:11434";

function positiveInt(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function runtimeFromEnv(env: Env = process.env): LlmRuntime {
  const url = (env.LLM_URL ?? "").trim() || DEFAULT_URL;
  if (url.toLowerCase() === "off") return new DisabledRuntime();
  const provider = (env.LLM_PROVIDER ?? "ollama").trim().toLowerCase();
  if (provider === "openai" || provider === "vllm") return new OpenAiCompatibleRuntime(url, (env.LLM_API_KEY ?? "").trim());
  const threads = Number.parseInt(env.LLM_THREADS ?? "", 10);
  return new OllamaRuntime(url, {
    contextTokens: positiveInt(env.LLM_CONTEXT, 16_384),
    ...(Number.isFinite(threads) && threads > 0 ? { threads } : {}),
  });
}

export function assistantConfigFromEnv(env: Env = process.env): AssistantConfig {
  return {
    defaultModel: (env.LLM_MODEL ?? "").trim() || "qwen2.5:14b",
    timeoutMs: positiveInt(env.LLM_TIMEOUT_MS, 120_000),
    perUserConcurrency: 2,
  };
}
