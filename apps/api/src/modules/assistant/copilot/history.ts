// ============================================================================
// IRIS — Copilot · l'historique que l'on montre au modèle
//
// LE BUDGET DE FENÊTRE EST UNE CONTRAINTE DURE. Qwen 2.5 14b : 32 768 jetons
// au total, imposés par le GGUF ; Ollama refuse au-delà. Système ~1 500,
// message utilisateur ~3 500, réponse 4 000 : il reste peu pour l'historique.
// Deux tours (quatre messages), chacun tronqué, tiennent dans ~1 000 jetons —
// facteur de sécurité ×3 sur la fenêtre.
// ============================================================================

/** Ce que l'historique a besoin de savoir d'un message de la conversation. */
export interface LogEntryLike {
  role: string;
  text: string;
  refused?: boolean;
}

/** Un message de la conversation montrée au modèle (la consigne système est ajoutée à part). */
export type LlmMessage = { role: "user" | "assistant"; content: string };

/** Tours conservés dans l'invite (un tour = question + réponse). */
export const MAX_TURNS = 2;
export const MAX_ASSISTANT_CHARS = 800;
export const MAX_USER_CHARS = 600;

/**
 * Construit les messages d'historique à partir du journal.
 *
 * Les refus du garde-fou sont exclus : rejouer un refus apprendrait au modèle
 * la forme du refus, pas la conversation. La troncature est DURE : jamais
 * 40 000 jetons d'ancien markdown ne remontent dans l'invite.
 */
export function buildLlmHistory(log: LogEntryLike[], maxTurns = MAX_TURNS): LlmMessage[] {
  const out: LlmMessage[] = [];
  for (const m of log.slice(-(maxTurns * 2))) {
    if (!m.text || !m.text.trim() || m.refused) continue;
    let content = m.text;
    if (m.role === "assistant" && content.length > MAX_ASSISTANT_CHARS) content = content.slice(0, MAX_ASSISTANT_CHARS) + "\n[…tronqué…]";
    if (m.role === "user" && content.length > MAX_USER_CHARS) content = content.slice(0, MAX_USER_CHARS) + "\n[…trop long tronqué…]";
    if (m.role === "user" || m.role === "assistant") out.push({ role: m.role, content });
  }
  return out;
}
