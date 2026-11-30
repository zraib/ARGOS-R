// ============================================================================
// ARGOS — session IRIS sur les appels au runtime IA
//
// Sur la station, le navigateur joint Ollama par le relais `/llm` de Traefik,
// qui n'a plus le droit de laisser passer un appel anonyme : il vérifie la
// session auprès de l'API (forwardAuth). Le jeton n'est donc joint QUE pour un
// point d'accès relatif à la page (`/llm`) — jamais à un runtime tiers ou
// direct (`http://127.0.0.1:11434`, un vLLM), qui n'a pas à le recevoir.
// ============================================================================

import { getStoredToken } from "@/lib/api";

/** En-têtes d'un appel au runtime IA : `extra`, plus la session si le relais est celui de la station. */
export function llmHeaders(endpoint: string, extra: Record<string, string> = {}): Record<string, string> {
  if (!endpoint.startsWith("/")) return extra;
  const token = getStoredToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}
