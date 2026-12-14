// ============================================================================
// IRIS — adaptateur pour un runtime compatible OpenAI (vLLM, llama.cpp
// server, LM Studio…)
//
// Routes `/v1/models` et `/v1/chat/completions` ; la réponse au fil de l'eau
// arrive en Server-Sent Events (`data: {...}`, puis `data: [DONE]`). Une clé
// (`LLM_API_KEY`) part dans l'en-tête `Authorization` quand le runtime en
// exige une : elle reste sur le serveur, jamais dans une page.
// ============================================================================

import type { LlmRuntime, RuntimeChatRequest, RuntimeChatResult, RuntimeModel, RuntimeStats } from "@/modules/assistant/ports/llm-runtime.port";
import { errorText, forEachLine, isAbort } from "@/modules/assistant/infrastructure/http-lines";

type Usage = { prompt_tokens?: number; completion_tokens?: number };

export class OpenAiCompatibleRuntime implements LlmRuntime {
  readonly kind = "openai" as const;
  readonly label = "Serveur compatible OpenAI";

  constructor(
    readonly endpoint: string,
    private readonly apiKey: string,
  ) {}

  /** `LLM_URL` peut finir par `/v1` ou non : les deux désignent le même serveur. */
  private url(path: string): string {
    return `${this.endpoint.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1${path}`;
  }

  private headers(json: boolean): Record<string, string> {
    return {
      ...(json ? { "Content-Type": "application/json" } : {}),
      ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
    };
  }

  async listModels(signal: AbortSignal): Promise<RuntimeModel[] | null> {
    try {
      const r = await fetch(this.url("/models"), { headers: this.headers(false), signal });
      if (!r.ok) return null;
      const d = (await r.json()) as { data?: { id?: string }[] };
      return (d.data ?? []).filter((m): m is { id: string } => typeof m.id === "string" && m.id !== "").map((m) => ({ name: m.id }));
    } catch {
      return null;
    }
  }

  async chat(req: RuntimeChatRequest): Promise<RuntimeChatResult> {
    const t0 = Date.now();
    try {
      const r = await fetch(this.url("/chat/completions"), {
        method: "POST",
        headers: this.headers(true),
        body: JSON.stringify({ model: req.model, messages: req.messages, temperature: req.temperature, max_tokens: req.maxTokens, stream: false }),
        signal: req.signal,
      });
      if (!r.ok) return this.failure(r.status, await r.text().catch(() => ""));
      const d = (await r.json()) as { choices?: { message?: { content?: string } }[]; usage?: Usage };
      const text = d.choices?.[0]?.message?.content ?? "";
      if (!text.trim()) return { ok: false, text: "", error: `${req.model} : réponse vide du modèle` };
      return { ok: true, text, stats: statsOf(d.usage, Date.now() - t0) };
    } catch (e) {
      if (isAbort(e, req.signal)) return { ok: false, text: "", aborted: true, error: "interrompu" };
      return { ok: false, text: "", error: `runtime injoignable (${(e as Error).message})` };
    }
  }

  async stream(req: RuntimeChatRequest, onDelta: (delta: string) => void): Promise<RuntimeChatResult> {
    const t0 = Date.now();
    let text = "";
    let usage: Usage | undefined;
    try {
      const r = await fetch(this.url("/chat/completions"), {
        method: "POST",
        headers: this.headers(true),
        body: JSON.stringify({
          model: req.model,
          messages: req.messages,
          temperature: req.temperature,
          max_tokens: req.maxTokens,
          stream: true,
          stream_options: { include_usage: true },
        }),
        signal: req.signal,
      });
      if (!r.ok || !r.body) return this.failure(r.status, await r.text().catch(() => ""));
      await forEachLine(r.body, (line) => {
        if (!line.startsWith("data:")) return;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        let j: { choices?: { delta?: { content?: string } }[]; usage?: Usage };
        try {
          j = JSON.parse(payload);
        } catch {
          return;
        }
        const chunk = j.choices?.[0]?.delta?.content ?? "";
        if (chunk) {
          text += chunk;
          onDelta(chunk);
        }
        if (j.usage) usage = j.usage;
      });
      if (!text.trim()) return { ok: false, text: "", error: `${req.model} : réponse vide du modèle` };
      return { ok: true, text, stats: statsOf(usage, Date.now() - t0) };
    } catch (e) {
      if (isAbort(e, req.signal)) return { ok: false, text, aborted: true, error: "interrompu" };
      return { ok: false, text, error: `runtime injoignable (${(e as Error).message})` };
    }
  }

  async warm(): Promise<void> {
    // Un serveur compatible OpenAI garde son modèle chargé : rien à préchauffer.
  }

  private failure(status: number, body: string): RuntimeChatResult {
    const modelMissing = status === 404 && /model/i.test(body);
    return { ok: false, text: "", error: errorText(status, body), ...(modelMissing ? { modelMissing } : {}) };
  }
}

/** Ces serveurs donnent les jetons, pas les durées : la durée est mesurée ici, sur la sortie. */
function statsOf(usage: Usage | undefined, elapsedMs: number): RuntimeStats | undefined {
  if (!usage) return undefined;
  return {
    promptTokens: usage.prompt_tokens ?? 0,
    promptSec: 0,
    outputTokens: usage.completion_tokens ?? 0,
    outputSec: elapsedMs / 1000,
  };
}
