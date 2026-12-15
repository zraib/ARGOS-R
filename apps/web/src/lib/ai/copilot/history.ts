// ============================================================================
// lib/ai/copilot/history.ts — ce que le poste garde et renvoie de la conversation
//
// Le serveur montre au modèle les deux derniers tours, tronqués (ADR 0030) :
// le poste lui renvoie seulement les derniers messages du journal, sans
// données. Il garde la purge douce de son journal, qui borne ce qu'il stocke.
// ============================================================================

import { COPILOT_TURN_CHARS, COPILOT_TURNS, type CopilotTurn } from "@/lib/ai/client";

/** Ce que la conversation a besoin de savoir d'un message du journal. */
export interface LogEntryLike {
  id: string;
  role: string;
  text: string;
  layer1?: string;
  refused?: boolean;
}

/** Au-delà de ce nombre de messages, le journal est purgé au prochain tour. */
export const PURGE_ABOVE = 8;
/** Ce que la purge garde : les 4 derniers messages (deux tours). */
export const PURGE_KEEP = 4;

/**
 * Les derniers messages du journal, tels que le serveur les attend : le
 * serveur y cherche l'incident dont on parlait (« et le bilan ? ») et montre
 * au modèle les deux derniers tours, sans les refus.
 */
export function turnsFromLog(log: readonly LogEntryLike[]): CopilotTurn[] {
  const out: CopilotTurn[] = [];
  for (const m of log.slice(-COPILOT_TURNS)) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    out.push({
      role: m.role,
      text: m.text.slice(0, COPILOT_TURN_CHARS),
      ...(m.layer1 ? { layer1: m.layer1.slice(0, 500) } : {}),
      ...(m.refused ? { refused: true } : {}),
    });
  }
  return out;
}

/**
 * Purge douce du journal : au-delà de `PURGE_ABOVE` messages, ne garde que les
 * `PURGE_KEEP` derniers messages IA. Les entrées qui ne sont pas des messages
 * IA (identifiant sans préfixe `ai-`) sont toujours conservées.
 *
 * Rend le même tableau si rien ne change, pour que l'appelant sache s'il doit
 * écrire dans le magasin.
 */
export function purgeLog<T extends LogEntryLike>(all: T[], visible: LogEntryLike[]): T[] {
  if (visible.length <= PURGE_ABOVE) return all;
  const keep = new Set(visible.slice(visible.length - PURGE_KEEP).map((m) => m.id));
  const purged = all.filter((m) => keep.has(m.id) || !m.id.startsWith("ai-"));
  return purged.length === all.length ? all : purged;
}
