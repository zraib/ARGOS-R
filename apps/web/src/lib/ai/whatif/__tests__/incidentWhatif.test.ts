import { describe, expect, it } from "vitest";
import { buildBaseline, deltaMentions, simulateWhatIf } from "@/lib/ai/whatif/incidentWhatif";
import { DEFAULT_DELTAS, type WhatIfContext, type WhatIfDeltas } from "@/lib/ai/whatif/types";

const base: WhatIfContext = {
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

describe("simulateWhatIf", () => {
  const contextes: [string, WhatIfContext][] = [
    ["situation courante", base],
    ["aucun hôpital proche (saturation 0)", { ...base, nearbyHospitals: 0, hospitalSatPct: 0 }],
    ["incident grave, vent fort", { ...base, severity: "high", windKmh: 90, casualties: 0 }],
    ["incident mineur sans victime ni météo", { ...base, severity: "low", casualties: 0, windKmh: 0, rain24Mm: 0, seismicEffectiveMag: 0 }],
  ];

  it.each(contextes)("curseurs au neutre : aucun écart (%s)", (_nom, ctx) => {
    const r = simulateWhatIf(ctx, DEFAULT_DELTAS);
    expect(r.deltaScore).toBe(0);
    expect(r.impactClass).toBe("neutre");
    for (const m of r.simulated.subMetrics) expect(m.delta, m.key).toBe(0);
    expect(r.simulated.subMetrics.map((m) => m.value)).toEqual(buildBaseline(ctx).subMetrics.map((m) => m.value));
  });

  it("le vent pèse dans le sens demandé", () => {
    const meteo = (windMult: number) =>
      simulateWhatIf(base, { ...DEFAULT_DELTAS, windMult }).simulated.subMetrics.find((m) => m.key === "weatherImpact")!.value;
    expect(meteo(2)).toBeGreaterThan(meteo(1));
    expect(meteo(0.5)).toBeLessThan(meteo(1));
  });

  it("des lits en plus font baisser la saturation des hôpitaux", () => {
    const r = simulateWhatIf(base, { ...DEFAULT_DELTAS, addHospitalBeds: 100 });
    expect(r.simulated.subMetrics.find((m) => m.key === "hospitalSat")!.delta).toBeLessThan(0);
  });
});

// Le moteur ne rédige rien : il rend des clés et des valeurs, que l'écran met
// en mots dans sa langue (texts.ts).
describe("simulateWhatIf — sortie structurée", () => {
  it("cite les leviers modifiés, dans l'ordre réponse, aléas, bilan, sévérité", () => {
    expect(deltaMentions(DEFAULT_DELTAS)).toEqual([]);
    expect(
      deltaMentions({
        aggravationPct: -35,
        addUnits: 5,
        addHospitalBeds: 80,
        windMult: 0.8,
        rainAddMm: 40,
        seismicAddMag: 0.4,
        addCasualties: 10,
        addAffected: 50,
      }),
    ).toEqual([
      { kind: "units", value: 5 },
      { kind: "beds", value: 80 },
      { kind: "wind", value: 0.8 },
      { kind: "rain", value: 40 },
      { kind: "quake", value: 0.4 },
      { kind: "casualties", value: 10 },
      { kind: "affected", value: 50 },
      { kind: "severityWorsened", value: 35 },
    ]);
    expect(deltaMentions({ ...DEFAULT_DELTAS, aggravationPct: 20 })).toEqual([{ kind: "severityEased", value: 20 }]);
  });

  it("ajoute la précision propre au type d'incident", () => {
    const hint = (ctx: WhatIfContext, d: Partial<WhatIfDeltas>) => simulateWhatIf(ctx, { ...DEFAULT_DELTAS, ...d }).interpret.hint;
    expect(hint(base, {})).toBeNull();
    expect(hint(base, { rainAddMm: 80 })).toBe("flood_rain");
    expect(hint({ ...base, incidentType: "wildfire" }, { windMult: 1.8 })).toBe("fire_wind");
    expect(hint({ ...base, incidentType: "earthquake" }, { seismicAddMag: 0.6 })).toBe("quake_magnitude");
    expect(hint({ ...base, incidentType: "road_accident" }, { rainAddMm: 40 })).toBe("road_weather");
    expect(hint(base, { addUnits: 4 })).toBe("mass_deployment");
    expect(hint(base, { addHospitalBeds: 60 })).toBe("extended_beds");
  });

  it("rend toujours trois actions, par priorité puis par impact", () => {
    const r = simulateWhatIf(base, { ...DEFAULT_DELTAS, rainAddMm: 80 });
    expect(r.topActions).toHaveLength(3);
    expect(r.topActions[0]).toEqual({ key: "evacuate_basins", priority: 1, estimatedImpact: 13 });
    for (let i = 1; i < r.topActions.length; i++) {
      const a = r.topActions[i - 1];
      const b = r.topActions[i];
      expect(a.priority < b.priority || (a.priority === b.priority && a.estimatedImpact >= b.estimatedImpact)).toBe(true);
    }
    // Un incident calme, sans levier : seules les actions génériques restent.
    const calme = simulateWhatIf({ ...base, incidentType: "other", severity: "low", casualties: 0, hospitalSatPct: 0 }, DEFAULT_DELTAS);
    expect(calme.topActions.map((a) => a.key)).toEqual(["sitrep", "field_awareness", "crisis_cells"]);
  });

  it("qualifie la probabilité de chaque échéance par le sens de l'écart", () => {
    expect(simulateWhatIf(base, DEFAULT_DELTAS).simulated.h12.probabilityKind).toBe("future");
    expect(simulateWhatIf(base, { ...DEFAULT_DELTAS, rainAddMm: 200, windMult: 2 }).simulated.h12.probabilityKind).toBe("worsening");
    expect(simulateWhatIf(base, { ...DEFAULT_DELTAS, addUnits: 10, addHospitalBeds: 200, aggravationPct: 50 }).simulated.h12.probabilityKind).toBe("residual");
  });

  it("nomme les zones par le contexte, sinon par leur rang", () => {
    const anonymes = simulateWhatIf(base, DEFAULT_DELTAS).simulated.regions;
    expect(anonymes.map((r) => [r.region, r.rank])).toEqual([[null, 0], [null, 1], [null, 2], [null, 3]]);
    const nommees = simulateWhatIf({ ...base, nearbyRegions: ["Marrakech-Safi", "Safi"] }, DEFAULT_DELTAS).simulated.regions;
    expect(nommees.map((r) => [r.region, r.rank])).toEqual([["Marrakech-Safi", 0], ["Safi", 1]]);
    // Le risque décroît d'une couronne à la suivante.
    expect(anonymes[0].score).toBeGreaterThanOrEqual(anonymes[3].score);
  });
});
