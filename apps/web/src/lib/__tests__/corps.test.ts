import { describe, expect, it } from "vitest";
import { CORPS, CORPS_ICONS, CORPS_ORDER, corpsLabel, corpsOf } from "@/lib/corps";
import { CONSOLE_FR } from "@/lib/i18n/areas/console.fr";
import { CONSOLE_EN } from "@/lib/i18n/areas/console.en";
import { CONSOLE_AR } from "@/lib/i18n/areas/console.ar";
import { unitChange, type UnitEditState } from "@/components/entites/EditUnitModal";

describe("corps d'appartenance des unités", () => {
  it("range les corps dans l'ordre du terrain, « non déclaré » en dernier", () => {
    expect(CORPS).toEqual(["far", "gr", "dgsn", "pc", "fa"]);
    expect(CORPS_ORDER).toEqual(["far", "gr", "dgsn", "pc", "fa", "none"]);
  });

  it("lit le corps déclaré, et « none » pour un corps absent ou inconnu", () => {
    expect(corpsOf({ corps: "dgsn" })).toBe("dgsn");
    expect(corpsOf({})).toBe("none");
    expect(corpsOf({ corps: undefined })).toBe("none");
    expect(corpsOf({ corps: "marine" as never })).toBe("none");
    expect(corpsOf({ corps: "" as never })).toBe("none");
  });

  it("a un pictogramme et un nom dans chaque langue pour chaque rang", () => {
    for (const k of CORPS_ORDER) {
      expect(CORPS_ICONS[k]).toMatch(/^M/);
      for (const d of [CONSOLE_FR, CONSOLE_EN, CONSOLE_AR]) {
        const l = corpsLabel(k, d);
        expect(l.short.trim()).not.toBe("");
        expect(l.long.trim()).not.toBe("");
      }
    }
  });
});

describe("modification d'une unité depuis sa fiche", () => {
  const base: UnitEditState = { cmdt: "Cdt A.", lead: null, eff: 120, dispo: "ready", readiness: 85, capabilities: ["sar"], corps: "" };

  it("n'envoie rien quand rien ne change", () => {
    expect(unitChange(base, { ...base })).toBeNull();
  });

  it("envoie le corps choisi, et lui seul quand c'est le seul changement", () => {
    expect(unitChange(base, { ...base, corps: "gr" })).toEqual({ corps: "gr" });
    expect(unitChange({ ...base, corps: "far" }, { ...base, corps: "pc" })).toEqual({ corps: "pc" });
    expect(unitChange({ ...base, corps: "far" }, { ...base, corps: "far" })).toBeNull();
  });

  it("n'efface jamais un corps déclaré (le serveur n'en accepte pas d'autre que les cinq)", () => {
    expect(unitChange({ ...base, corps: "far" }, { ...base, corps: "" })).toBeNull();
  });
});
