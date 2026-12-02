import { describe, expect, it } from "vitest";
import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { SIMULATION_AR } from "@/lib/i18n/areas/simulation.ar";
import { SIMULATION_EN } from "@/lib/i18n/areas/simulation.en";
import { SIMULATION_FR } from "@/lib/i18n/areas/simulation.fr";
import type { Lang } from "@/lib/types";
import { simulateWhatIf } from "@/lib/ai/whatif/incidentWhatif";
import { WHAT_IF_PRESETS } from "@/lib/ai/whatif/presets";
import {
  actionLabel,
  factorLabel,
  interpretText,
  leverValue,
  presetName,
  presetSummary,
  probabilityText,
  regionName,
  type WhatIfFormat,
} from "@/lib/ai/whatif/texts";
import { DEFAULT_DELTAS, type WhatIfContext } from "@/lib/ai/whatif/types";

const fmt = (lang: Lang): WhatIfFormat => ({
  n: (v, opts) => formatNumber(v, opts, lang),
  pct: (p) => formatPercent(p, 0, lang),
});
const FR = SIMULATION_FR.whatif;
const EN = SIMULATION_EN.whatif;
const AR = SIMULATION_AR.whatif;

/** Retire les isolats de direction et les espaces insécables, pour comparer du texte lisible. */
const lisible = (s: string) => s.replace(/[⁦⁩]/g, "").replace(/[  ]/g, " ");

const crue: WhatIfContext = {
  incidentType: "flood",
  region: "Marrakech-Safi",
  severity: "medium",
  durationMin: 180,
  deployedUnits: 3,
  nearbyHospitals: 2,
  hospitalSatPct: 62,
  casualties: 14,
  affected: 320,
  windKmh: 38,
  rain24Mm: 45,
  seismicEffectiveMag: 0.3,
};

describe("mise en mots du scénario « Et si »", () => {
  it("écrit la valeur d'un levier avec le signe, les décimales et l'unité de la langue", () => {
    expect(lisible(leverValue("windMult", 1.8, FR, fmt("fr")))).toBe("×1,80");
    expect(lisible(leverValue("windMult", 1.8, EN, fmt("en")))).toBe("×1.80");
    expect(lisible(leverValue("addHospitalBeds", 120, FR, fmt("fr")))).toBe("+120 lits");
    expect(lisible(leverValue("addUnits", 0, FR, fmt("fr")))).toBe("+0");
    expect(lisible(leverValue("aggravationPct", -35, FR, fmt("fr")))).toBe("−35 pts");
    expect(lisible(leverValue("aggravationPct", 0, EN, fmt("en")))).toBe("0 pts");
    expect(lisible(leverValue("seismicAddMag", 0.6, FR, fmt("fr")))).toBe("+0,6 Mw");
    expect(lisible(leverValue("seismicAddMag", 0, FR, fmt("fr")))).toBe("0 Mw");
  });

  it("isole le nombre signé de gauche à droite, pas son unité", () => {
    expect(leverValue("rainAddMm", 80, AR, fmt("ar"))).toBe("⁦+80⁩ مم");
  });

  it("résume un scénario prédéfini à partir de ses leviers", () => {
    const preset = (id: string) => WHAT_IF_PRESETS.find((p) => p.id === id)!;
    expect(presetName(preset("weather_storm_dbl"), FR)).toBe("Tempête double");
    expect(lisible(presetSummary(preset("weather_storm_dbl"), FR, fmt("fr")))).toBe("Vent ×1,80 · pluie +80 mm");
    expect(lisible(presetSummary(preset("weather_storm_dbl"), EN, fmt("en")))).toBe("Wind ×1.80 · rain +80 mm");
    expect(lisible(presetSummary(preset("violent_wildfire"), FR, fmt("fr")))).toBe("Vent ×2,00 · personnes affectées +80 · sévérité aggravée de 35 pts");
    expect(lisible(presetSummary(preset("rapid_containment"), FR, fmt("fr")))).toBe("Unités +5 · lits d'hôpital +80 · sévérité atténuée de 30 pts");
    // Chaque scénario prédéfini a un nom et un résumé dans les trois langues.
    for (const p of WHAT_IF_PRESETS) {
      for (const [x, lang] of [[FR, "fr"], [EN, "en"], [AR, "ar"]] as const) {
        expect(presetName(p, x)).toBeTruthy();
        expect(presetSummary(p, x, fmt(lang))).not.toContain("{");
      }
    }
  });

  it("compose la lecture d'ensemble : constat, précision, leviers modifiés", () => {
    const impact = simulateWhatIf(crue, { ...DEFAULT_DELTAS, rainAddMm: 80, addUnits: 2 });
    const texte = lisible(interpretText(impact, FR, fmt("fr")));
    expect(texte.startsWith(lisible(FR.verdict[impact.impactClass]))).toBe(true);
    expect(texte).toContain(lisible(FR.hint.flood_rain));
    expect(texte.endsWith("Leviers modifiés : unités +2, pluie +80 mm.")).toBe(true);
    // Sans levier modifié : le constat seul.
    const neutre = simulateWhatIf(crue, DEFAULT_DELTAS);
    expect(interpretText(neutre, EN, fmt("en"))).toBe(EN.verdict.neutre);
    // En arabe, la liste se sépare par la virgule arabe.
    expect(interpretText(impact, AR, fmt("ar"))).toContain("، ");
  });

  it("écrit la probabilité d'une échéance avec le pourcentage de la langue", () => {
    const h = simulateWhatIf(crue, DEFAULT_DELTAS).simulated.h12;
    expect(lisible(probabilityText(h, FR, fmt("fr")))).toBe(`Risque futur : ${h.probability} %`);
    expect(probabilityText(h, EN, fmt("en"))).toBe(`Future risk: ${h.probability}%`);
    expect(probabilityText({ ...h, probabilityKind: "worsening" }, EN, fmt("en"))).toBe(`Probability of worsening: ${h.probability}%`);
    expect(lisible(probabilityText({ ...h, probabilityKind: "residual" }, FR, fmt("fr")))).toBe(`Risque résiduel : ${h.probability} %`);
  });

  it("nomme facteurs, zones et actions dans la langue reçue", () => {
    const impact = simulateWhatIf(crue, { ...DEFAULT_DELTAS, rainAddMm: 80 });
    expect(impact.simulated.subMetrics.map((m) => factorLabel(m.key, EN))).toEqual([
      "Initial severity",
      "Human toll",
      "Unit shortfall",
      "Saturation of nearby hospitals",
      "Weather impact",
      "Seismic impact (EMSC)",
      "Incident duration",
    ]);
    expect(impact.simulated.regions.map((r) => regionName(r, FR))).toEqual(FR.zones);
    expect(regionName({ region: "Safi", rank: 1, score: 40, delta: 0 }, FR)).toBe("Safi");
    expect(actionLabel(impact.topActions[0], FR)).toBe(FR.action.evacuate_basins);
    expect(actionLabel(impact.topActions[0], AR)).toBe(AR.action.evacuate_basins);
  });
});
