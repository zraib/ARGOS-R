// ============================================================================
// IRIS — adaptateurs des runtimes de langage, contre un faux serveur HTTP
//
// Le faux serveur parle comme Ollama (`/api/tags`, `/api/chat` en NDJSON) et
// comme un serveur compatible OpenAI (`/v1/models`, `/v1/chat/completions` en
// SSE). Les fragments sont envoyés coupés au milieu des lignes, comme le
// réseau le fait.
// ============================================================================

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { OllamaRuntime } from "@/modules/assistant/infrastructure/ollama.runtime";
import { OpenAiCompatibleRuntime } from "@/modules/assistant/infrastructure/openai-compatible.runtime";
import { runtimeFromEnv } from "@/modules/assistant/infrastructure/runtime.factory";
import type { RuntimeChatRequest } from "@/modules/assistant/ports/llm-runtime.port";

interface Seen {
  path: string;
  auth?: string;
  body: Record<string, unknown>;
}

let server: Server;
let base = "";
const seen: Seen[] = [];
/** Comportement du faux serveur pour le prochain appel. */
let mode: "ok" | "missing" | "slow" = "ok";

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

/** Écrit un texte en morceaux coupés n'importe où. */
async function writeInPieces(res: ServerResponse, text: string): Promise<void> {
  for (let i = 0; i < text.length; i += 7) {
    res.write(text.slice(i, i + 7));
    await new Promise((r) => setImmediate(r));
  }
  res.end();
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const body = await readBody(req);
    seen.push({ path: req.url ?? "", auth: req.headers.authorization, body });
    if (mode === "missing") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: `model "${String(body.model)}" not found, try pulling it first` }));
      return;
    }
    if (mode === "slow") {
      res.writeHead(200, { "Content-Type": "application/x-ndjson" });
      res.write(`${JSON.stringify({ message: { content: "Début" }, done: false })}\n`);
      return; // ne finit jamais : c'est le client qui coupe
    }
    if (req.url === "/api/tags") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ models: [{ name: "qwen2.5:14b", size: 9_000_000_000 }, { name: "" }, { name: "llama3:latest" }] }));
    } else if (req.url === "/api/chat" && body.stream) {
      res.writeHead(200, { "Content-Type": "application/x-ndjson" });
      const lines = [
        { message: { content: "Trois " }, done: false },
        { message: { content: "unités " }, done: false },
        { message: { content: "disponibles." }, done: false },
        { message: { content: "" }, done: true, prompt_eval_count: 812, prompt_eval_duration: 2e9, eval_count: 3, eval_duration: 5e8 },
      ];
      await writeInPieces(res, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    } else if (req.url === "/api/chat") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: { content: "Réponse complète." }, done: true, prompt_eval_count: 10, eval_count: 2 }));
    } else if (req.url === "/v1/models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: [{ id: "Qwen/Qwen2.5-14B-Instruct" }] }));
    } else if (req.url === "/v1/chat/completions" && body.stream) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const events = [
        { choices: [{ delta: { role: "assistant" } }] },
        { choices: [{ delta: { content: "Situation " } }] },
        { choices: [{ delta: { content: "stable." } }] },
        { choices: [], usage: { prompt_tokens: 120, completion_tokens: 2 } },
      ];
      await writeInPieces(res, events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n");
    } else if (req.url === "/v1/chat/completions") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "Brouillon." } }], usage: { prompt_tokens: 50, completion_tokens: 1 } }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
});

beforeEach(() => {
  seen.length = 0;
  mode = "ok";
});

const req = (over: Partial<RuntimeChatRequest> = {}): RuntimeChatRequest => ({
  model: "qwen2.5:14b",
  messages: [
    { role: "system", content: "consigne" },
    { role: "user", content: "Combien d'unités ?" },
  ],
  temperature: 0.2,
  maxTokens: 900,
  signal: AbortSignal.timeout(5_000),
  ...over,
});

describe("Ollama", () => {
  const ollama = () => new OllamaRuntime(`${base}/`, { contextTokens: 16_384 });

  it("liste les modèles installés (sans les entrées sans nom)", async () => {
    expect(await ollama().listModels(AbortSignal.timeout(2_000))).toEqual([{ name: "qwen2.5:14b", sizeBytes: 9_000_000_000 }, { name: "llama3:latest" }]);
  });

  it("répond au fil de l'eau, ligne par ligne, même coupées au milieu", async () => {
    const deltas: string[] = [];
    const res = await ollama().stream(req(), (d) => deltas.push(d));
    expect(deltas).toEqual(["Trois ", "unités ", "disponibles."]);
    expect(res).toMatchObject({ ok: true, text: "Trois unités disponibles.", stats: { promptTokens: 812, promptSec: 2, outputTokens: 3, outputSec: 0.5 } });
    // Les réglages qui comptaient côté poste sont repris par le serveur.
    expect(seen[0].body).toMatchObject({ model: "qwen2.5:14b", stream: true, think: false, keep_alive: "30m", options: { num_ctx: 16_384, num_predict: 900, temperature: 0.2 } });
  });

  it("répond d'un bloc", async () => {
    expect(await ollama().chat(req())).toMatchObject({ ok: true, text: "Réponse complète." });
  });

  it("un modèle absent est signalé comme tel", async () => {
    mode = "missing";
    expect(await ollama().chat(req())).toMatchObject({ ok: false, modelMissing: true });
  });

  it("un délai dépassé interrompt l'appel et garde le texte déjà reçu", async () => {
    mode = "slow";
    const res = await ollama().stream(req({ signal: AbortSignal.timeout(300) }), () => undefined);
    expect(res).toMatchObject({ ok: false, aborted: true, text: "Début" });
  });

  it("runtime injoignable : un échec nommé, jamais une exception", async () => {
    const off = new OllamaRuntime("http://127.0.0.1:9", { contextTokens: 1024 });
    expect(await off.listModels(AbortSignal.timeout(2_000))).toBeNull();
    expect(await off.chat(req())).toMatchObject({ ok: false, error: expect.stringContaining("injoignable") });
  });
});

describe("serveur compatible OpenAI (vLLM)", () => {
  const vllm = (key = "") => new OpenAiCompatibleRuntime(`${base}/v1`, key);

  it("liste les modèles, avec la clé du runtime quand il y en a une", async () => {
    expect(await vllm("secret-runtime").listModels(AbortSignal.timeout(2_000))).toEqual([{ name: "Qwen/Qwen2.5-14B-Instruct" }]);
    expect(seen[0]).toMatchObject({ path: "/v1/models", auth: "Bearer secret-runtime" });
  });

  it("lit le flux SSE jusqu'à [DONE], avec les jetons consommés", async () => {
    const deltas: string[] = [];
    const res = await vllm().stream(req(), (d) => deltas.push(d));
    expect(deltas).toEqual(["Situation ", "stable."]);
    expect(res).toMatchObject({ ok: true, text: "Situation stable.", stats: { promptTokens: 120, outputTokens: 2 } });
    expect(seen[0].auth).toBeUndefined();
    expect(seen[0].body).toMatchObject({ stream: true, max_tokens: 900, stream_options: { include_usage: true } });
  });

  it("répond d'un bloc", async () => {
    expect(await vllm().chat(req())).toMatchObject({ ok: true, text: "Brouillon." });
  });
});

describe("choix du runtime au démarrage", () => {
  it("Ollama par défaut, compatible OpenAI sur demande, coupé avec `off`", () => {
    expect(runtimeFromEnv({}).kind).toBe("ollama");
    expect(runtimeFromEnv({}).endpoint).toBe("http://127.0.0.1:11434");
    expect(runtimeFromEnv({ LLM_PROVIDER: "vllm", LLM_URL: "http://gpu:8000" }).kind).toBe("openai");
    expect(runtimeFromEnv({ LLM_URL: "off" }).kind).toBe("off");
  });
});
