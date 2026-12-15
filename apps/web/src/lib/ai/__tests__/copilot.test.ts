import { describe, expect, it } from "vitest";
import { purgeLog, turnsFromLog } from "@/lib/ai/copilot/history";
import { rowFreeBeds, rowFreeIcu } from "@/lib/ai/copilot/answer";
import { llmTimeoutMs, measureLabel } from "@/lib/ai/copilot/turn";

// ============================================================================
// Orchestration du Copilot (lib/ai/copilot)
//
// Ce qui reste au poste depuis que la première couche tourne sur le serveur
// (ADR 0030) : la conversation renvoyée (bornée), la purge du journal, les
// lits libres d'une ligne d'hôpital et la patience accordée à un modèle local.
// ============================================================================

const msg = (role: string, text: string, extra: Partial<{ id: string; refused: boolean }> = {}) => ({
  id: extra.id ?? `ai-${Math.random()}`,
  role,
  text,
  refused: extra.refused,
});

describe("conversation renvoyée au serveur", () => {
  it("les quinze derniers messages, texte borné, refus signalés", () => {
    const log = [
      ...Array.from({ length: 20 }, (_, i) => msg(i % 2 ? "assistant" : "user", `m${i}`)),
      msg("assistant", "x".repeat(5000), { refused: true }),
    ];
    const turns = turnsFromLog(log);
    expect(turns).toHaveLength(15);
    expect(turns[0].text).toBe("m6");
    expect(turns[14]).toEqual({ role: "assistant", text: "x".repeat(4000), refused: true });
  });

  it("garde ce que la première couche avait lu, et rien d'autre que les rôles de la conversation", () => {
    const turns = turnsFromLog([{ id: "s", role: "system", text: "consigne" }, { id: "a", role: "assistant", text: "r", layer1: "détail INC-2616" }]);
    expect(turns).toEqual([{ role: "assistant", text: "r", layer1: "détail INC-2616" }]);
  });
});

describe("purge douce du journal", () => {
  it("ne touche à rien sous le seuil", () => {
    const all = Array.from({ length: 8 }, (_, i) => msg("user", `m${i}`, { id: `ai-${i}` }));
    expect(purgeLog(all, all)).toBe(all);
  });

  it("au-delà, garde les quatre derniers messages IA et tout ce qui n'est pas IA", () => {
    const all = [msg("system", "salut", { id: "sys-1" }), ...Array.from({ length: 9 }, (_, i) => msg("user", `m${i}`, { id: `ai-${i}` }))];
    const p = purgeLog(all, all);
    expect(p.map((m) => m.id)).toEqual(["sys-1", "ai-5", "ai-6", "ai-7", "ai-8"]);
  });
});

describe("lits libres d'une ligne d'hôpital", () => {
  it("rien d'inventé sans déclaration", () => {
    expect(rowFreeBeds({ occPct: null, lits: 200 })).toBeNull();
    expect(rowFreeIcu({ icuPct: null, rea: 20 })).toBeNull();
    expect(rowFreeBeds({ occPct: 75, lits: 200 })).toBe(50);
    expect(rowFreeIcu({ icuPct: 25, rea: 20 })).toBe(15);
  });
});

describe("délais et mesures", () => {
  it("un modèle local reçoit au moins 70 s, une question longue 120 s", () => {
    expect(llmTimeoutMs(false, "état hôpitaux")).toBe(70_000);
    expect(llmTimeoutMs(true, "état hôpitaux")).toBe(90_000);
    expect(llmTimeoutMs(true, "quel est l'état des hôpitaux de la région nord")).toBe(120_000);
  });

  it("la mesure dit « cache » quand l'invite n'a rien coûté", () => {
    expect(measureLabel({ promptTokens: 2100, promptSec: 0.01, outputTokens: 90, outputSec: 2 })).toContain("(cache)");
    expect(measureLabel({ promptTokens: 2100, promptSec: 3.2, outputTokens: 90, outputSec: 2 })).toMatch(/en 3\.2s.*45\/s/);
    expect(measureLabel(undefined)).toBe("");
  });
});
