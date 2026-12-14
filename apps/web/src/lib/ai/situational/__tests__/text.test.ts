import { describe, expect, it } from "vitest";
import { saFactorValue, saText, type SaFormat } from "@/lib/ai/situational/text";
import { SA_TEXT_KEYS, type SaPhrase } from "@/lib/ai/situational/types";
import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { ANTICIPATION_FR } from "@/lib/i18n/areas/anticipation.fr";
import { ANTICIPATION_EN } from "@/lib/i18n/areas/anticipation.en";
import { ANTICIPATION_AR } from "@/lib/i18n/areas/anticipation.ar";
import type { Lang } from "@/lib/types";

// ============================================================================
// Conscience situationnelle — écriture des phrases.
//
// Le serveur IRIS calcule la situation (apps/api, module assistant) et rend
// chaque texte comme une phrase du dictionnaire désignée par sa clé ; l'écran
// l'écrit dans la langue de l'interface. Ces tests tiennent ce second bout :
// la chaîne écrite en français, en anglais et en arabe.
// ============================================================================

const fmt = (lang: Lang): SaFormat => ({
  n: (v, opts) => formatNumber(v, opts, lang),
  pct: (points) => formatPercent(points, 0, lang),
});

const DICTS = { fr: ANTICIPATION_FR.pred.sa, en: ANTICIPATION_EN.pred.sa, ar: ANTICIPATION_AR.pred.sa } as const;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("écriture des phrases — dans la langue de l'interface", () => {
  const rouge: SaPhrase = { key: "syn_red", vars: { n: 3, p: 93, lieu: "Marrakech-Safi" } };

  it("français : libellé d'abord, espaces insécables, pourcentage au format de la langue", () => {
    expect(saText(rouge, DICTS.fr, fmt("fr"))).toBe(
      "Incidents critiques : 3 · hôpital le plus chargé : 93 % · priorité : Marrakech-Safi.",
    );
    // Juste à 1 comme à 0 : aucun accord ne dépend du nombre.
    expect(saText({ key: "syn_red_bare", vars: { n: 1 } }, DICTS.fr, fmt("fr"))).toBe("Incidents critiques : 1.");
    expect(saText({ key: "syn_calm", vars: { total: 0 } }, DICTS.fr, fmt("fr"))).toBe("Situation maîtrisée · incidents actifs : 0.");
  });

  it("anglais et arabe : la même phrase, sans un mot de français", () => {
    expect(saText(rouge, DICTS.en, fmt("en"))).toBe("Critical incidents: 3 · most loaded hospital: 93% · priority: Marrakech-Safi.");
    const ar = saText(rouge, DICTS.ar, fmt("ar"));
    expect(ar).toMatch(/[؀-ۿ]/);
    expect(ar).toContain("Marrakech-Safi");
    expect(ar.replace("Marrakech-Safi", "")).not.toMatch(/[A-Za-zÀ-ÿ]/);
  });

  it("les grands nombres prennent les séparateurs de la langue", () => {
    const phrase: SaPhrase = { key: "syn_surveillance", vars: { total: 1250 } };
    expect(saText(phrase, DICTS.fr, fmt("fr"))).toContain("1 250");
    expect(saText(phrase, DICTS.en, fmt("en"))).toContain("1,250");
  });

  it("un texte libre (modèle, désignation d'article) s'écrit tel quel", () => {
    expect(saText("Crue de l'oued Souss — renforts demandés.", DICTS.ar, fmt("ar"))).toBe("Crue de l'oued Souss — renforts demandés.");
  });

  it("chaque phrase du moteur existe dans les trois langues, avec les mêmes variables", () => {
    for (const lang of ["fr", "en", "ar"] as const) expect(Object.keys(DICTS[lang]).sort()).toEqual([...SA_TEXT_KEYS].sort());
    for (const k of SA_TEXT_KEYS) {
      expect(placeholders(DICTS.en[k]), k).toEqual(placeholders(DICTS.fr[k]));
      expect(placeholders(DICTS.ar[k]), k).toEqual(placeholders(DICTS.fr[k]));
    }
  });

  it("aucun gabarit français ne garde « (s) », « % » collé ou « : » sans insécable", () => {
    for (const k of SA_TEXT_KEYS) {
      expect(DICTS.fr[k], k).not.toMatch(/\(s\)|\S%| [:%]/);
    }
  });

  it("valeur d'un facteur : pourcentage, variation signée, compte, texte du modèle", () => {
    expect(saFactorValue({ value: 93, unit: "pct" }, fmt("fr"))).toBe("93 %");
    expect(saFactorValue({ value: 93, unit: "pct" }, fmt("en"))).toBe("93%");
    expect(saFactorValue({ value: 35, unit: "delta_pct" }, fmt("fr"))).toBe("+35 %");
    expect(saFactorValue({ value: 2 }, fmt("fr"))).toBe("2");
    expect(saFactorValue({ value: "3 unités" }, fmt("fr"))).toBe("3 unités");
    expect(saFactorValue({}, fmt("fr"))).toBeNull();
  });
});
