import { describe, expect, it } from "vitest";
import { aggregateHospitalsFacts, generateSummaryFallback, type SummaryWording } from "@/lib/ai/llmHospinetSummary";
import { hospitalTypeLabel, kindLabel, kindLong } from "@/lib/hospitals";
import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { SANTE_FR } from "@/lib/i18n/areas/sante.fr";
import { SANTE_EN } from "@/lib/i18n/areas/sante.en";
import { SANTE_AR } from "@/lib/i18n/areas/sante.ar";
import type { FieldHospital, Hospital, Lang } from "@/lib/types";

// La synthèse calculée d'Hospinet s'écrit dans la langue de l'écran : ses
// phrases viennent du dictionnaire, ses nombres des formateurs reçus.

const DECLARE = "2026-12-01T08:00:00Z";

const hop = (id: string, over: Partial<Hospital> = {}): Hospital => ({
  id, nom: id, ville: "Rabat", lits: 200, occ: 0, rea: 20, reaOcc: 0, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: [-6.84, 34.02],
  ...over,
});

const camp = (hid: string, cap: number, occ: number): FieldHospital => ({
  id: `FH-${hid}`, hid, nom: hid, kind: "mil_field", cap, occ, reserved: 0, short: 0, statut: "op", ll: [-6.84, 34.02], specialties: [],
  deployedAt: "2026-11-30T08:00:00Z", reportedAt: "2026-11-30T08:00:00Z",
});

const ETATS: Record<Lang, SummaryWording["etat"]> = {
  fr: { ok: "nominal", tight: "tendu", critical: "saturé" },
  en: { ok: "nominal", tight: "strained", critical: "saturated" },
  ar: { ok: "عادي", tight: "متوتر", critical: "مشبّع" },
};
const GABARITS = { fr: SANTE_FR.ia_sum, en: SANTE_EN.ia_sum, ar: SANTE_AR.ia_sum };

const wording = (lang: Lang): SummaryWording => ({
  t: GABARITS[lang],
  etat: ETATS[lang],
  n: (v) => formatNumber(v, undefined, lang),
  pct: (p) => formatPercent(p, 0, lang),
  service: (nom) => nom,
});

/** Espaces insécables ramenées à l'espace simple, pour comparer des phrases. */
const plat = (s: string) => s.replace(/[  ]/g, " ");

describe("synthèse calculée d'Hospinet", () => {
  const reseau = [
    hop("HM", { kind: "mil", lits: 20000, occ: 15000, rea: 400, reaOcc: 100, amb: 1200, heli: 6, staff: 4100, reportedAt: DECLARE }),
    hop("CHU", { kind: "civ_univ", lits: 10287, occ: 9800, rea: 300, reaOcc: 290, amb: 40, heli: 1, staff: 900, reportedAt: DECLARE }),
  ];

  it("écrit les nombres avec les séparateurs de la langue", () => {
    const f = aggregateHospitalsFacts(reseau, [camp("HMC-1", 1500, 300)]);
    expect(f.lits).toBe(30287);

    const fr = plat(generateSummaryFallback(f, wording("fr")));
    expect(fr).toContain("Lits : 30 287 ; lits libres : 5 487 (18 %)");
    expect(fr).toContain("lits de réanimation libres : 310 sur 700.");
    expect(fr).toContain("État global : tendu (82 % d'occupation).");
    expect(fr).toContain("Hôpitaux de campagne déployés : 1 ; lits libres : 1 200 sur 1 500 (80 %).");
    expect(fr).not.toMatch(/\(s\)/);

    const en = generateSummaryFallback(f, wording("en"));
    expect(en).toContain("30,287");
    expect(en).toContain("82%");
    expect(en).not.toMatch(/établissement|Réseau|hôpitaux/);

    const ar = generateSummaryFallback(f, wording("ar"));
    expect(ar).not.toMatch(/[A-Za-zÀ-ÿ]{4,}/);
  });

  it("nomme le palier avec les seuils des écrans : saturé à 92 %, tendu dès 75 %", () => {
    const etat = (occ: number) => {
      const f = aggregateHospitalsFacts([hop("H", { lits: 100, occ, reportedAt: DECLARE })], []);
      return plat(generateSummaryFallback(f, wording("fr")));
    };
    expect(etat(74)).toContain("État global : nominal (74 % d'occupation).");
    expect(etat(75)).toContain("État global : tendu (75 % d'occupation).");
    expect(etat(91)).toContain("État global : tendu (91 % d'occupation).");
    expect(etat(92)).toContain("État global : saturé (92 % d'occupation).");
  });

  it("sans aucune déclaration : pas de lits libres ni de taux inventés", () => {
    const f = aggregateHospitalsFacts([hop("H1"), hop("H2")], []);
    const texte = plat(generateSummaryFallback(f, wording("fr")));
    expect(texte).toBe(
      "Réseau Hospinet. Établissements permanents : 2 ; hôpitaux de campagne : 0. " +
        "Aucun établissement n'a encore déclaré son occupation : lits libres et saturation ne sont pas renseignés.",
    );
  });

  it("déclaration partielle : le dit en tête, et ne compte que les déclarants", () => {
    const f = aggregateHospitalsFacts([hop("H1", { occ: 100, reportedAt: DECLARE }), hop("H2")], []);
    const texte = plat(generateSummaryFallback(f, wording("fr")));
    expect(texte.startsWith("Chiffres déclarés par 1 des 2 établissements ; les autres ne sont pas renseignés.")).toBe(true);
    expect(texte).toContain("Lits : 200 ; lits libres : 100 (50 %)");
  });

  it("ne laisse aucun gabarit sans valeur", () => {
    const f = aggregateHospitalsFacts(reseau, [camp("HMC-1", 1500, 300)], {
      HM: [{ nom: "Réanimation", lits: 100, occ: 95 }],
    });
    for (const lang of ["fr", "en", "ar"] as const) {
      expect(generateSummaryFallback(f, wording(lang))).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });
});

describe("libellés des catégories d'établissement", () => {
  it("se lisent dans la langue du dictionnaire reçu", () => {
    expect(kindLabel("civ_univ", SANTE_FR)).toBe("Universitaire (CHU)");
    expect(kindLabel("civ_univ", SANTE_EN)).toBe("University (CHU)");
    expect(kindLong("mil_field", SANTE_EN)).toBe("Military field hospital");
    // Catégorie inconnue ou absente : civil, comme `kindDef`.
    expect(kindLabel(undefined, SANTE_FR)).toBe("Civil (CHP)");
  });

  it("traduisent le type par défaut, gardent un type saisi librement", () => {
    expect(hospitalTypeLabel(hop("H", { kind: "mil" }), SANTE_EN)).toBe("Military hospital");
    expect(hospitalTypeLabel(hop("H", { kind: "mil", type: "Hôpital militaire" }), SANTE_EN)).toBe("Military hospital");
    expect(hospitalTypeLabel(hop("H", { kind: "mil", type: "Hôpital militaire général" }), SANTE_EN)).toBe("Military general hospital");
    expect(hospitalTypeLabel(hop("H", { kind: "civ", type: "Centre hospitalier provincial (CHP)" }), SANTE_EN)).toBe("Provincial hospital (CHP)");
    expect(hospitalTypeLabel(hop("H", { kind: "civ", type: "Clinique privée" }), SANTE_EN)).toBe("Clinique privée");
  });
});
