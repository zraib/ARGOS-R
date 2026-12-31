import { describe, expect, it } from "vitest";
import { sumLosses, sumTolls, tollKeysOf, tollOf } from "@/lib/casualties";
import { aggregateCasualties } from "@/lib/derive";
import { tollLine } from "@/components/incidents/incidentView";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import type { Incident } from "@/lib/types";

// Mêmes cas que `apps/api/src/shared/casualties.spec.ts` : le poste et le
// serveur doivent dire le même chiffre.
describe("bilan humain — une seule règle de lecture", () => {
  it("les « blessés » d'une épidémie sans compteur dédié sont des infectés, comptés une fois", () => {
    expect(tollOf("epidemic", { dead: 2, injured: 43, missing: 0 })).toEqual({ dead: 2, injured: 0, infected: 43, contaminated: 0, missing: 0, total: 45 });
  });

  it("ceux d'un incident chimique ou industriel sont des contaminés", () => {
    expect(tollOf("nrbc", { dead: 0, injured: 23, missing: 2 })).toMatchObject({ injured: 0, contaminated: 23, total: 25 });
    expect(tollOf("industrial", { dead: 3, injured: 41, missing: 1 })).toMatchObject({ injured: 0, contaminated: 41, total: 45 });
  });

  it("un séisme garde ses blessés ; un compteur dédié, même à zéro, laisse les blessés être des blessés", () => {
    expect(tollOf("earthquake", { dead: 34, injured: 187, missing: 12 })).toMatchObject({ injured: 187, infected: 0, contaminated: 0, total: 233 });
    expect(tollOf("nrbc", { dead: 0, injured: 4, missing: 0, contaminated: 9 })).toMatchObject({ injured: 4, contaminated: 9, total: 13 });
    expect(tollOf("epidemic", { dead: 0, injured: 4, missing: 0, infected: 0 })).toMatchObject({ injured: 4, infected: 0, total: 4 });
  });

  it("aucun bilan, ou un compteur négatif, vaut zéro", () => {
    expect(tollOf("flood", undefined).total).toBe(0);
    expect(tollOf("flood", { dead: -3, injured: 1, missing: 0 })).toMatchObject({ dead: 0, total: 1 });
  });
});

describe("bilan humain — ce que montre l'écran", () => {
  it("décès, la nature centrale et les disparus ; toute autre nature seulement si elle est présente", () => {
    expect(tollKeysOf("flood", tollOf("flood", { dead: 0, injured: 0, missing: 0 }))).toEqual(["dead", "injured", "missing"]);
    expect(tollKeysOf("nrbc", tollOf("nrbc", { dead: 0, injured: 0, missing: 0, contaminated: 9 }))).toEqual(["dead", "contaminated", "missing"]);
    expect(tollKeysOf("nrbc", tollOf("nrbc", { dead: 0, injured: 4, missing: 0, contaminated: 9 }))).toEqual(["dead", "contaminated", "injured", "missing"]);
  });

  it("la même phrase partout", () => {
    expect(tollLine("epidemic", tollOf("epidemic", { dead: 2, injured: 43, missing: 0 }), FR_MODULES.wizard, String)).toBe("Décès\u00a02 · Infectés\u00a043 · Disparus\u00a00");
  });
});

describe("situation nationale — les chiffres s'additionnent", () => {
  const inc = (id: string, type: string, casualties: Incident["casualties"], archived = false) => ({ id, type, casualties, archived }) as Incident;
  const liste = [
    inc("A", "earthquake", { dead: 34, injured: 187, missing: 12 }),
    inc("B", "epidemic", { dead: 2, injured: 43, missing: 0 }),
    inc("C", "nrbc", { dead: 0, injured: 23, missing: 2 }),
    inc("D", "nrbc", { dead: 0, injured: 0, missing: 0, contaminated: 9 }),
    inc("E", "flood", { dead: 5, injured: 5, missing: 5 }, true),
    inc("F", "flood", undefined),
  ];
  const agg = aggregateCasualties(liste);

  it("le total est la somme des natures, des lignes par type et des incidents", () => {
    const t = agg.totals;
    expect(t).toEqual({ dead: 36, injured: 187, infected: 43, contaminated: 32, missing: 14, total: 312 });
    expect(agg.byType.reduce((s, r) => s + r.total, 0)).toBe(t.total);
    expect(agg.topImpact.reduce((s, r) => s + r.impact, 0)).toBe(t.total);
    expect(sumTolls(liste.filter((i) => !i.archived))).toEqual(t);
  });

  it("un incident archivé ne compte plus, un incident sans bilan n'est pas classé", () => {
    expect(agg.topImpact.map((x) => x.incident.id)).toEqual(["A", "B", "C", "D"]);
  });
});

// Réponse 70 : « Oui, et les civils ne voient pas ce chiffre » (ADR 0050).
describe("pertes militaires, à part du bilan", () => {
  it("s'additionnent entre elles, jamais au bilan", () => {
    const inc = { type: "flood", casualties: { dead: 2, injured: 0, missing: 0 }, militaryLosses: { dead: 1, injured: 4, missing: 0 } };
    expect(sumLosses([inc, { militaryLosses: { dead: 0, injured: 1, missing: 2 } }, {}])).toEqual({ dead: 1, injured: 5, missing: 2 });
    expect(sumTolls([inc]).total).toBe(2);
  });

  it("aucune reçue : rien, pas un zéro", () => {
    expect(sumLosses([{}, {}])).toBeNull();
  });
});
