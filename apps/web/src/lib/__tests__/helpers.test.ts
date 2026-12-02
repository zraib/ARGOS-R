import { describe, expect, it } from "vitest";
import { llToSvg, occBarClass, sevBadge, sharePct, stBadge, svgToLL } from "@/lib/helpers";
import { FR_DICT } from "@/lib/i18n/translations.fr";

describe("helpers", () => {
  it("svg ↔ [lng, lat] : aller-retour stable", () => {
    const { x, y } = llToSvg([-7.59, 33.57]);
    const [lng, lat] = svgToLL(x, y);
    expect(lng).toBeCloseTo(-7.59, 1);
    expect(lat).toBeCloseTo(33.57, 1);
  });
  it("les classes d'occupation changent aux seuils (75 % tendu, 92 % saturé)", () => {
    expect(occBarClass(74)).toBe(occBarClass(0));
    expect(occBarClass(75)).not.toBe(occBarClass(74));
    expect(occBarClass(91)).toBe(occBarClass(75));
    expect(occBarClass(92)).not.toBe(occBarClass(91));
    expect(occBarClass(100)).toBe(occBarClass(92));
  });
  it("chaque gravité et chaque statut a un libellé non vide", () => {
    for (const s of ["high", "medium", "low"] as const) expect(sevBadge(s, FR_DICT).label).not.toBe("");
    for (const s of ["open", "prog", "closed"] as const) expect(stBadge(s, FR_DICT).label).not.toBe("");
  });
  it("part en % : null sans total, jamais NaN", () => {
    expect(sharePct(0, 0)).toBeNull();
    expect(sharePct(3, 0)).toBeNull();
    expect(sharePct(1, 4)).toBe(25);
    expect(sharePct(2, 3)).toBe(67);
  });
});
