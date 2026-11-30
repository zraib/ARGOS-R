import { afterEach, describe, expect, it, vi } from "vitest";

// Le relais /llm de la station exige une session : le jeton part vers lui, et
// vers lui seulement — jamais vers un runtime direct ou tiers.
describe("llmHeaders", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("@/lib/api");
  });

  const load = async (token: string | null) => {
    vi.doMock("@/lib/api", () => ({ getStoredToken: () => token }));
    return (await import("@/lib/ai/llm-auth")).llmHeaders;
  };

  it("joint la session au relais de la station (/llm)", async () => {
    const llmHeaders = await load("jeton-123");
    expect(llmHeaders("/llm", { "Content-Type": "application/json" })).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer jeton-123",
    });
  });

  it("ne la joint jamais à un runtime direct ou tiers", async () => {
    const llmHeaders = await load("jeton-123");
    expect(llmHeaders("http://127.0.0.1:11434")).toEqual({});
    expect(llmHeaders("https://llm.example.org", { "Content-Type": "application/json" })).toEqual({ "Content-Type": "application/json" });
  });

  it("sans session, rien n'est ajouté", async () => {
    const llmHeaders = await load(null);
    expect(llmHeaders("/llm")).toEqual({});
  });
});
