import { buildLlmHistory, MAX_TURNS } from "@/modules/assistant/copilot/history";
import { layer1Shortcut, shouldMountBlocks, structuredBlocks } from "@/modules/assistant/copilot/blocks";
import type { AiAnswer } from "@/modules/assistant/copilot/types";

// ============================================================================
// Première couche du Copilot — historique montré au modèle et blocs
//
// Elles protègent deux choses : la fenêtre de contexte du modèle (historique
// borné) et l'honnêteté de l'affichage (pas de blocs sous une intention
// incomprise).
// ============================================================================

const msg = (role: string, text: string, extra: Partial<{ refused: boolean }> = {}) => ({
  role,
  text,
  refused: extra.refused,
});

describe("historique montré au modèle", () => {
  it("ne garde que les deux derniers tours", () => {
    const log = Array.from({ length: 10 }, (_, i) => msg(i % 2 ? "assistant" : "user", `m${i}`));
    const h = buildLlmHistory(log);
    expect(h).toHaveLength(MAX_TURNS * 2);
    expect(h[0].content).toBe("m6");
  });

  it("exclut les refus du garde-fou et les messages vides", () => {
    const h = buildLlmHistory([msg("user", "q"), msg("assistant", "refus", { refused: true }), msg("assistant", "   ")]);
    expect(h).toEqual([{ role: "user", content: "q" }]);
  });

  it("tronque DUR : jamais 40 000 caractères d'ancien markdown", () => {
    const h = buildLlmHistory([msg("assistant", "x".repeat(5000)), msg("user", "y".repeat(5000))]);
    expect(h[0].content.length).toBeLessThan(900);
    expect(h[0].content).toMatch(/tronqué/);
    expect(h[1].content.length).toBeLessThan(700);
  });
});

describe("blocs structurés", () => {
  const answer = { intent: "hospitals", units: [1], hospitals: [2], topEquip: [3] } as unknown as AiAnswer;

  it("aucun bloc sous une intention incomprise", () => {
    expect(shouldMountBlocks({ intent: "unknown" } as unknown as AiAnswer)).toBe(false);
    expect(structuredBlocks({ ...answer, intent: "unknown" } as AiAnswer)).toEqual({});
  });

  it("les équipements sont renommés `equipment` pour le journal", () => {
    expect(structuredBlocks(answer)).toMatchObject({ units: [1], hospitals: [2], equipment: [3] });
  });

  it("les intentions servies par la Couche 1 seule sont nommées", () => {
    expect(layer1Shortcut({ intent: "greeting" } as unknown as AiAnswer)).toBe("social");
    expect(layer1Shortcut({ intent: "equipment_critical_status" } as unknown as AiAnswer)).toBe("equipment");
    expect(layer1Shortcut({ intent: "cross_analysis" } as unknown as AiAnswer)).toBe("cross_analysis");
    expect(layer1Shortcut({ intent: "hospitals" } as unknown as AiAnswer)).toBeNull();
  });
});
