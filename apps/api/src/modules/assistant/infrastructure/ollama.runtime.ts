// ============================================================================
// IRIS — adaptateur Ollama
//
// Les réglages ci-dessous ont été mesurés sur la station quand le navigateur
// parlait lui-même à Ollama ; ils sont repris tels quels :
//   - `think: false` : les modèles à raisonnement (qwen3…) écrivent sinon leur
//     réflexion dans un champ à part et laissent la réponse vide ;
//   - `keep_alive: 30m` : recharger un modèle de 20 Go coûtait ~80 s ;
//   - `num_ctx` 16384 et `num_batch` 128 : la mémoire tient sur la station.
// ============================================================================

import type { LlmRuntime, RuntimeChatRequest, RuntimeChatResult, RuntimeModel, RuntimeStats } from "@/modules/assistant/ports/llm-runtime.port";
import { errorText, forEachLine, isAbort } from "@/modules/assistant/infrastructure/http-lines";

export interface OllamaOptions {
  /** Taille du contexte (`num_ctx`). */
  contextTokens: number;
  /** Fils de calcul (`num_thread`) ; absent = choix d'Ollama. */
  threads?: number;
}

/** Mesures du dernier fragment d'Ollama (`done: true`). */
function statsOf(j: Record<string, unknown>): RuntimeStats | undefined {
  if (j.done !== true) return undefined;
  const n = (k: string) => (typeof j[k] === "number" ? (j[k] as number) : 0);
  return {
    promptTokens: n("prompt_eval_count"),
    promptSec: n("prompt_eval_duration") / 1e9,
    outputTokens: n("eval_count"),
    outputSec: n("eval_duration") / 1e9,
  };
}

export class OllamaRuntime implements LlmRuntime {
  readonly kind = "ollama" as const;
  readonly label = "Ollama";

  constructor(
    readonly endpoint: string,
    private readonly options: OllamaOptions,
  ) {}

  private url(path: string): string {
    return `${this.endpoint.replace(/\/+$/, "")}${path}`;
  }

  private body(req: RuntimeChatRequest, stream: boolean): string {
    return JSON.stringify({
      model: req.model,
      messages: req.messages,
      stream,
      think: false,
      keep_alive: "30m",
      options: {
        temperature: req.temperature,
        num_ctx: this.options.contextTokens,
        num_batch: 128,
        num_predict: req.maxTokens,
        ...(this.options.threads ? { num_thread: this.options.threads } : {}),
      },
    });
  }

  async listModels(signal: AbortSignal): Promise<RuntimeModel[] | null> {
    try {
      const r = await fetch(this.url("/api/tags"), { signal });
      if (!r.ok) return null;
      const d = (await r.json()) as { models?: { name?: string; size?: number }[] };
      return (d.models ?? [])
        .filter((m): m is { name: string; size?: number } => typeof m.name === "string" && m.name !== "")
        .map((m) => ({ name: m.name, ...(typeof m.size === "number" ? { sizeBytes: m.size } : {}) }));
    } catch {
      return null;
    }
  }

  async chat(req: RuntimeChatRequest): Promise<RuntimeChatResult> {
    try {
      const r = await fetch(this.url("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: this.body(req, false),
        signal: req.signal,
      });
      if (!r.ok) return this.failure(r.status, await r.text().catch(() => ""));
      const data = (await r.json()) as Record<string, unknown> & { message?: { content?: string; thinking?: string } };
      const text = data.message?.content ?? "";
      // Une réponse vide n'est pas une réussite : on nomme la cause probable.
      if (!text.trim()) {
        const why = data.message?.thinking ? "le modèle a raisonné sans conclure (budget de jetons atteint)" : "réponse vide du modèle";
        return { ok: false, text: "", error: `${req.model} : ${why}` };
      }
      return { ok: true, text, stats: statsOf(data) };
    } catch (e) {
      if (isAbort(e, req.signal)) return { ok: false, text: "", aborted: true, error: "interrompu" };
      return { ok: false, text: "", error: `runtime injoignable (${(e as Error).message})` };
    }
  }

  async stream(req: RuntimeChatRequest, onDelta: (delta: string) => void): Promise<RuntimeChatResult> {
    let text = "";
    let stats: RuntimeStats | undefined;
    try {
      const r = await fetch(this.url("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: this.body(req, true),
        signal: req.signal,
      });
      if (!r.ok || !r.body) return this.failure(r.status, await r.text().catch(() => ""));
      await forEachLine(r.body, (line) => {
        let j: Record<string, unknown> & { message?: { content?: string }; error?: string };
        try {
          j = JSON.parse(line);
        } catch {
          return;
        }
        const chunk = j.message?.content ?? "";
        if (chunk) {
          text += chunk;
          onDelta(chunk);
        }
        stats = statsOf(j) ?? stats;
      });
      if (!text.trim()) return { ok: false, text: "", error: `${req.model} : réponse vide du modèle`, stats };
      return { ok: true, text, stats };
    } catch (e) {
      if (isAbort(e, req.signal)) return { ok: false, text, aborted: true, error: "interrompu" };
      return { ok: false, text, error: `runtime injoignable (${(e as Error).message})` };
    }
  }

  async warm(model: string, systemPrompt: string, signal: AbortSignal): Promise<void> {
    try {
      await fetch(this.url("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: "OK" },
          ],
          stream: false,
          think: false,
          keep_alive: "30m",
          options: { num_ctx: this.options.contextTokens, num_batch: 128, num_predict: 1 },
        }),
        signal,
      });
    } catch {
      // Le préchauffage est une commodité : son échec ne casse rien.
    }
  }

  private failure(status: number, body: string): RuntimeChatResult {
    const modelMissing = status === 404 && /model/i.test(body);
    return { ok: false, text: "", error: errorText(status, body), ...(modelMissing ? { modelMissing } : {}) };
  }
}
