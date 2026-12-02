import { describe, expect, it } from "vitest";
import { buildBaseline, simulateWhatIf } from "@/lib/ai/whatif/incidentWhatif";
import { DEFAULT_DELTAS, type WhatIfContext } from "@/lib/ai/whatif/types";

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
