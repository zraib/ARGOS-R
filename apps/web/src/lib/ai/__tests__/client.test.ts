import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ============================================================================
// Copilot — lecture du flux NDJSON de l'API.
//
// Le poste ne parle qu'à `/api/assistant/copilot` : une ligne JSON par
// événement (start, token, refused, done, error). Ces tests tiennent la
// lecture : texte cumulé, modèle annoncé, refus du garde-fou, délai du serveur,
// compte déjà occupé, ligne coupée entre deux paquets.
// ============================================================================

const unauthorized = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/api", () => ({
  api: {},
  API_BASE: "http://api.test",
  getStoredToken: () => "jeton",
  handleUnauthorized: () => {
    unauthorized.calls += 1;
  },
}));

import { askCopilot } from "@/lib/ai/client";

/** Réponse en flux : chaque morceau est livré tel quel, coupures comprises. */
function flux(morceaux: string[], status = 200): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const m of morceaux) c.enqueue(enc.encode(m));
      c.close();
    },
  });
  return new Response(body, { status, headers: { "Content-Type": "application/x-ndjson" } });
}

const ligne = (e: object) => `${JSON.stringify(e)}\n`;
const question = { question: "Situation ?", messages: [{ role: "user" as const, content: "Situation ?" }], lang: "fr" as const };

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  unauthorized.calls = 0;
});
afterEach(() => vi.unstubAllGlobals());

describe("askCopilot", () => {
  it("cumule les fragments, annonce le modèle et rend les mesures", async () => {
    fetchMock.mockResolvedValue(
      flux([
        ligne({ type: "start", model: "qwen2.5:14b" }),
        ligne({ type: "token", text: "Deux " }) + ligne({ type: "token", text: "incidents" }),
        ligne({ type: "done", model: "qwen2.5:14b", durationMs: 900, stats: { promptTokens: 10, promptSec: 0.1, outputTokens: 2, outputSec: 0.2 } }),
      ]),
    );
    const vus: string[] = [];
    let annonce = "";
    const r = await askCopilot(question, { onToken: (t) => vus.push(t), onStart: (m) => (annonce = m) });
    expect(vus).toEqual(["Deux ", "Deux incidents"]);
    expect(annonce).toBe("qwen2.5:14b");
    expect(r).toMatchObject({ ok: true, text: "Deux incidents", model: "qwen2.5:14b", stats: { outputTokens: 2 } });
  });

  it("envoie la question à l'API avec le jeton de session, jamais de consigne système", async () => {
    fetchMock.mockResolvedValue(flux([ligne({ type: "done", model: "m", durationMs: 1 })]));
    await askCopilot(question, { onToken: () => undefined });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/assistant/copilot");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jeton");
    const corps = JSON.parse(String(init.body)) as { messages: { role: string }[] };
    expect(corps.messages.every((m) => m.role !== "system")).toBe(true);
  });

  it("une ligne coupée entre deux paquets est lue entière", async () => {
    const l = ligne({ type: "token", text: "bonjour" });
    fetchMock.mockResolvedValue(flux([l.slice(0, 9), l.slice(9), ligne({ type: "done", model: "m", durationMs: 1 })]));
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r.text).toBe("bonjour");
    expect(r.ok).toBe(true);
  });

  it("le garde-fou du serveur refuse : texte de refus, sans erreur", async () => {
    fetchMock.mockResolvedValue(flux([ligne({ type: "refused", text: "Demande refusée." })]));
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r).toMatchObject({ ok: false, refused: true, text: "Demande refusée." });
  });

  it("délai dépassé côté serveur : interrompu, avec le texte déjà reçu", async () => {
    fetchMock.mockResolvedValue(
      flux([ligne({ type: "token", text: "Début" }), ligne({ type: "error", model: "m", error: "délai dépassé", durationMs: 120000, timeout: true })]),
    );
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r).toMatchObject({ ok: false, aborted: true, text: "Début", error: "délai dépassé" });
  });

  it("deux demandes déjà en cours (429) : occupé, message de l'API", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "Deux demandes en cours." }), { status: 429 }));
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r).toMatchObject({ ok: false, busy: true, error: "Deux demandes en cours." });
  });

  it("session expirée (401) : la session est fermée", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r.ok).toBe(false);
    expect(unauthorized.calls).toBe(1);
  });

  it("flux terminé sans verdict : échec, pas une réponse vide prise pour bonne", async () => {
    fetchMock.mockResolvedValue(flux([ligne({ type: "token", text: "moi" })]));
    const r = await askCopilot(question, { onToken: () => undefined });
    expect(r).toMatchObject({ ok: false, text: "moi" });
  });
});
