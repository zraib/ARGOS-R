// ============================================================================
// lib/ai/copilot/turn.ts — un tour de parole avec le modèle, en flux
//
// CE QUE CE MODULE FAIT : pose la question à l'API (`askCopilot`), rend le
// flux à cadence fixe, surveille la fuite d'invite, borne le délai — et coupe
// alors la requête, ce qui libère la place du compte côté serveur — et
// QUALIFIE l'issue (texte reçu, réponse vide, délai expiré, erreur, refus de
// la garde, fuite détectée). Il ne touche ni au magasin ni à React :
// l'appelant reçoit des rappels de rendu et un verdict, et décide de ce qu'il
// écrit dans le journal.
//
// RENDU CADENCÉ. Le modèle produit ~45 jetons/s ; rendre à chaque jeton
// relançait à cette cadence les ~30 expressions régulières de `cleanFinalText`
// et `detectLeakedPrompt` sur TOUT le texte accumulé (coût quadratique), puis
// une réécriture complète du journal dans `localStorage`. L'œil ne distingue
// rien sous ~80 ms : on rend à cette cadence, et l'appelant ne persiste qu'à
// la fin.
// ============================================================================

import { cleanFinalText, detectLeakedPrompt } from "@/lib/ai/config";
import { askCopilot, type AssistantLang, type LlmStats } from "@/lib/ai/client";
import type { LlmMessage } from "./history";

/** Cadence de rendu du flux à l'écran. */
export const RENDU_MS = 80;

/**
 * Délai accordé au modèle avant de retomber sur la Couche 1.
 *
 * Le premier jeton d'un modèle local de 9 Go arrive souvent après 20–35 s
 * (chargement, chauffe). Les anciens délais de 15/25 s étaient TOUJOURS sous
 * le premier jeton : on retombait systématiquement sur la Couche 1. Une
 * question longue (> 6 mots) reçoit plus de marge.
 */
export function llmTimeoutMs(online: boolean, question: string): number {
  const base = online ? 90_000 : 70_000;
  const mots = question.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(base, mots > 6 ? 120_000 : base);
}

/** Le libellé de mesure ajouté sous une réponse réussie — des chiffres du runtime, pas une estimation. */
export function measureLabel(stats: LlmStats | undefined): string {
  if (!stats) return "";
  const prompt = `prompt ${stats.promptTokens} jetons${stats.promptSec >= 0.05 ? ` en ${stats.promptSec.toFixed(1)}s` : " (cache)"}`;
  const debit = stats.outputSec > 0 ? (stats.outputTokens / stats.outputSec).toFixed(0) : "?";
  return ` · ${prompt} · ${stats.outputTokens} jetons à ${debit}/s`;
}

export interface TurnOptions {
  /** Le serveur annonce le modèle qui répond. */
  onStart?: (model: string) => void;
  /** Rendu intermédiaire : texte nettoyé + secondes jusqu'au premier jeton (null tant qu'aucun). */
  onRender: (text: string, firstTokenSec: string | null) => void;
  /** La fuite d'invite est détectée : l'appelant remplace le message par le refus. */
  onLeak: () => void;
  /** Vrai pour une salutation innocente : on laisse le modèle répondre poliment sans garde-fou. */
  skipLeakGuard: boolean;
  timeoutMs: number;
}

export type TurnOutcome =
  | { kind: "leaked"; durationSec: string }
  | { kind: "refused"; text: string; durationSec: string }
  | { kind: "empty"; reason: "timeout" | "http" | "blank"; error?: string; model?: string; durationSec: string }
  | { kind: "ok"; text: string; model?: string; stats?: LlmStats; firstTokenSec: string | null; durationSec: string };

/** Ce que le tour envoie : la question, la conversation (sans consigne système), la langue. */
export interface TurnRequest {
  question: string;
  messages: LlmMessage[];
  lang: AssistantLang;
  /** Modèle préféré du compte — retenu par le serveur seulement s'il y est autorisé. */
  model?: string;
}

/** Un tour complet : flux, rendu cadencé, garde-fou, délai, verdict. */
export async function runLlmTurn(request: TurnRequest, opts: TurnOptions): Promise<TurnOutcome> {
  const t0 = Date.now();
  const sec = (ms: number) => (ms / 1000).toFixed(1);
  let finished = false;
  let leaked = false;
  let llmText = "";
  let firstTokenAt: number | null = null;
  let renduPrevu: ReturnType<typeof setTimeout> | null = null;
  let dernierRendu = 0;

  const fuite = () => {
    if (leaked || opts.skipLeakGuard) return;
    leaked = true;
    opts.onLeak();
  };

  // Le délai COUPE la requête : le serveur arrête le modèle et rend la place.
  const ctrl = new AbortController();
  const delai = setTimeout(() => ctrl.abort(), opts.timeoutMs);
  const res = await askCopilot(
    {
      question: request.question,
      // Jamais de consigne système depuis le poste : le serveur la place lui-même.
      messages: request.messages.flatMap((m) => (m.role === "system" ? [] : [{ role: m.role, content: m.content }])),
      lang: request.lang,
      ...(request.model ? { model: request.model } : {}),
    },
    {
      signal: ctrl.signal,
      onStart: opts.onStart,
      onToken: (acc) => {
        if (finished || leaked) return;
        if (firstTokenAt === null) firstTokenAt = Date.now();
        llmText = acc;
        if (renduPrevu) return; // un rendu est déjà programmé
        const attente = Math.max(0, RENDU_MS - (Date.now() - dernierRendu));
        renduPrevu = setTimeout(() => {
          renduPrevu = null;
          dernierRendu = Date.now();
          try {
            if (finished || leaked) return;
            if (!opts.skipLeakGuard && detectLeakedPrompt(llmText)) {
              fuite();
              return;
            }
            opts.onRender(cleanFinalText(llmText), firstTokenAt ? sec(firstTokenAt - t0) : null);
          } catch (e) {
            // eslint-disable-next-line no-console
            console.warn("[Copilot] rendu du flux :", e);
          }
        }, attente);
      },
    },
  );
  clearTimeout(delai);
  finished = true;
  if (renduPrevu) clearTimeout(renduPrevu);
  const durationSec = sec(Date.now() - t0);

  if (leaked) return { kind: "leaked", durationSec };
  if (res.refused) return { kind: "refused", text: res.text, durationSec };
  if (!opts.skipLeakGuard && detectLeakedPrompt(llmText)) {
    fuite();
    return { kind: "leaked", durationSec };
  }
  if (!res.ok || !llmText.trim()) {
    if (res.aborted) return { kind: "empty", reason: "timeout", model: res.model, durationSec };
    if (!res.ok && typeof res.error === "string") return { kind: "empty", reason: "http", error: res.error, model: res.model, durationSec };
    return { kind: "empty", reason: "blank", model: res.model, durationSec };
  }
  return {
    kind: "ok",
    text: llmText,
    model: res.model,
    stats: res.stats,
    firstTokenSec: firstTokenAt ? sec(firstTokenAt - t0) : null,
    durationSec,
  };
}
