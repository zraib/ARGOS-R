// ============================================================================
// IRIS — l'assistant, vu du poste : des demandes à l'API, jamais au modèle
//
// Le navigateur ne connaît ni l'adresse du moteur de langage, ni sa clé, ni la
// consigne système : il demande une TÂCHE à `/api/assistant`, sous sa session
// et ses droits, et l'API choisit le modèle, place la consigne, borne le
// délai et donne la priorité aux questions des opérateurs sur les calculs de
// fond. Le Copilot répond au fil de l'eau en NDJSON (une ligne JSON par
// événement), lu ici avec le jeton de la session : d'abord la réponse de la
// première couche (lue par le serveur sur les données du compte), puis le
// texte du modèle quand elle ne suffit pas.
// ============================================================================

import { api, API_BASE, getStoredToken, handleUnauthorized, screenLang } from "@/lib/api";
import type { components } from "@/lib/api-client/openapi";
import type { CopilotLayer1, CopilotStreamEvent } from "@/lib/ai/copilot/answer";

export type AssistantStatus = components["schemas"]["AssistantStatus"];
export type AssistantAnswer = components["schemas"]["AssistantAnswer"];
export type AssistantModelList = components["schemas"]["AssistantModelList"];
export type AssistantSettingsView = components["schemas"]["AssistantSettingsView"];
export type LlmStats = components["schemas"]["AssistantStats"];
export type AssistantLang = "fr" | "en" | "ar";

/**
 * Un message déjà échangé, renvoyé avec la question : le serveur y cherche
 * l'incident dont on parlait et en montre les deux derniers tours au modèle.
 */
export interface CopilotTurn {
  role: "user" | "assistant";
  text: string;
  layer1?: string;
  refused?: boolean;
}

/** Messages renvoyés avec une question, et caractères gardés par message (bornes du serveur). */
export const COPILOT_TURNS = 15;
export const COPILOT_TURN_CHARS = 4_000;

/** Une question au Copilot : jamais de données ni de consigne, le serveur lit celles du compte. */
export interface CopilotAsk {
  question: string;
  turns: CopilotTurn[];
  lang: AssistantLang;
  /** Modèle préféré du compte — retenu par le serveur seulement s'il y est autorisé. */
  model?: string;
  /** Page ouverte (une fiche d'incident désigne l'incident de la question). */
  path?: string;
  /** Incident sélectionné sur la carte. */
  incidentId?: string;
  /** Fuseau du poste : « aujourd'hui » se lit à son heure. */
  timeZone?: string;
}

/** Message d'erreur lisible tiré d'une réponse d'erreur de l'API. */
function apiError(error: unknown, status: number): string {
  const m = (error as { message?: unknown } | undefined)?.message;
  const text = Array.isArray(m) ? m.join(" ; ") : typeof m === "string" ? m : "";
  return text || `HTTP ${status}`;
}

/** État de l'assistant pour ce compte, ou `null` si l'API ne répond pas (ou refuse). */
export async function fetchAssistantStatus(): Promise<AssistantStatus | null> {
  try {
    const res = await api.getAssistantStatus();
    return res.data ?? null;
  } catch {
    return null;
  }
}

/** Modèles installés sur le runtime de la station. */
export async function fetchAssistantModels(refresh = false): Promise<AssistantModelList | null> {
  try {
    const res = await api.getAssistantModels(refresh);
    return res.data ?? null;
  } catch {
    return null;
  }
}

/**
 * Demande à l'API de préchauffer le modèle (chargement et consigne en cache) :
 * la première vraie question ne paie pas les ~80 s de chargement. Rien
 * n'attend cette demande, et un échec ne casse rien.
 */
export function warmAssistant(lang: AssistantLang): void {
  void api.warmAssistant(lang).catch(() => undefined);
}

/** Les tâches en un seul message, chacune sous le droit de son écran. */
export type AssistantTask = "briefing-draft" | "incident-draft" | "incident-paraphrase" | "hospinet-summary" | "hospital-justification";

/**
 * Une tâche en un message : réponse complète, ou `ok: false` avec le motif
 * (runtime injoignable, délai, droit refusé, deux demandes déjà en cours…).
 * L'écran garde alors sa version calculée sans modèle.
 */
/** Réponse d'une tâche, avec ce que le poste sait en plus de l'échec. */
export type AssistantTaskResult = AssistantAnswer & {
  /** Le compte a déjà deux demandes en cours (429) : réessayer un peu plus tard. */
  busy?: boolean;
};

export async function runAssistantTask(task: AssistantTask, prompt: string, signal?: AbortSignal): Promise<AssistantTaskResult> {
  const failed = (error: string): AssistantTaskResult => ({ ok: false, text: "", model: "", error, durationMs: 0 });
  try {
    const res =
      task === "incident-draft" || task === "incident-paraphrase"
        ? await api.draftIncident(task === "incident-draft" ? "draft" : "paraphrase", prompt, signal)
        : task === "hospinet-summary"
          ? await api.summarizeHospinet(prompt, signal)
          : task === "briefing-draft"
            ? await api.draftBriefing(prompt, signal)
            : await api.justifyHospitals(prompt, signal);
    if (res.data) return res.data;
    const status = res.response.status;
    return { ...failed(apiError(res.error, status)), ...(status === 429 ? { busy: true } : {}) };
  } catch (e) {
    if (signal?.aborted) return { ...failed("annulé"), error: "annulé" };
    return failed(e instanceof Error ? e.message : "API injoignable");
  }
}

/** Issue d'une question au Copilot. */
export interface CopilotResult {
  ok: boolean;
  /** Texte reçu (complet si `ok`). */
  text: string;
  /** Modèle qui a répondu (annoncé par le serveur). */
  model?: string;
  error?: string;
  /** La garde du serveur a refusé la question, sans appel au modèle. */
  refused?: boolean;
  /** Interrompu par le poste (délai, question annulée). */
  aborted?: boolean;
  /** Le compte a déjà deux demandes en cours (429). */
  busy?: boolean;
  stats?: LlmStats;
  /** La réponse de la première couche, si le serveur l'a envoyée. */
  layer1?: CopilotLayer1;
}

/**
 * Une question au Copilot, au fil de l'eau. `onLayer1` reçoit la réponse de la
 * première couche, `onToken` le texte CUMULÉ du modèle à chaque fragment,
 * `onStart` le modèle annoncé par le serveur. Quand la première couche suffit
 * (`shortcut`), le flux s'arrête après elle : le résultat est `ok`, sans texte
 * de modèle.
 */
export async function askCopilot(
  body: CopilotAsk,
  opts: { onToken: (acc: string) => void; onStart?: (model: string) => void; onLayer1?: (answer: CopilotLayer1) => void; signal?: AbortSignal },
): Promise<CopilotResult> {
  let text = "";
  let model: string | undefined;
  let layer1: CopilotLayer1 | undefined;
  const withLayer1 = (r: CopilotResult): CopilotResult => (layer1 ? { ...r, layer1 } : r);
  try {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/assistant/copilot`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", "Accept-Language": screenLang(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        ...body,
        turns: body.turns.slice(-COPILOT_TURNS).map((t) => ({ ...t, text: t.text.slice(0, COPILOT_TURN_CHARS) })),
      }),
      signal: opts.signal,
    });
    if (res.status === 401) handleUnauthorized();
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => undefined);
      return { ok: false, text: "", error: apiError(err, res.status), busy: res.status === 429 };
    }
    let result: CopilotResult | null = null;
    const onEvent = (e: CopilotStreamEvent) => {
      if (e.type === "layer1") {
        layer1 = e.answer;
        opts.onLayer1?.(e.answer);
      } else if (e.type === "start") {
        model = e.model;
        opts.onStart?.(e.model);
      } else if (e.type === "token") {
        text += e.text;
        opts.onToken(text);
      } else if (e.type === "refused") {
        result = { ok: false, text: e.text, refused: true };
      } else if (e.type === "done") {
        result = { ok: text.trim() !== "", text, model: e.model, ...(e.stats ? { stats: e.stats } : {}), ...(text.trim() ? {} : { error: "réponse vide du modèle" }) };
      } else if (e.type === "error") {
        result = { ok: false, text, model: e.model || model, error: e.error, ...(e.timeout ? { aborted: true } : {}) };
      }
    };
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        try {
          onEvent(JSON.parse(line) as CopilotStreamEvent);
        } catch {
          /* ligne illisible : ignorée */
        }
      }
    }
    if (buf.trim()) {
      try {
        onEvent(JSON.parse(buf) as CopilotStreamEvent);
      } catch {
        /* fin de flux illisible : ignorée */
      }
    }
    if (result) return withLayer1(result);
    // La première couche suffisait : le serveur n'a pas consulté le modèle.
    if (layer1?.shortcut) return withLayer1({ ok: true, text: "" });
    return withLayer1({ ok: false, text, model, error: "flux interrompu" });
  } catch (e) {
    if (opts.signal?.aborted) return withLayer1({ ok: false, text, model, aborted: true, error: "interrompu" });
    return withLayer1({ ok: false, text, model, error: e instanceof Error ? e.message : "API injoignable" });
  }
}
