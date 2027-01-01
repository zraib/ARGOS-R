import { describe, expect, it } from "vitest";
import { bands, byMeasure, byThreat, leadMeasure, stepLevel, type ProvinceForecast, type River } from "@/lib/anticipation/forecast";
import { rangeTicks } from "@/lib/charts/scale";

const RAIN = { yellow: 30, orange: 50, red: 90 };
const COLD = { yellow: 0, orange: -5, red: -10, falling: true };
const DAY = { date: "2027-01-01", tmax: 20, tmin: 8, rain: 0, rainProb: 0, wind: 10, gust: 20, snow: 0, humidity: 50 };
const prov = (province: string, days: Partial<typeof DAY>[]): ProvinceForecast => ({ province, ll: [-6, 34], days: days.map((d) => ({ ...DAY, ...d })), levels: days.map(() => 1) }) as ProvinceForecast;
const THRESHOLDS = {
  rain: RAIN,
  gust: { yellow: 70, orange: 85, red: 100 },
  tmax: { yellow: 38, orange: 42, red: 46 },
  tmin: COLD,
  snow: { yellow: 5, orange: 20, red: 35 },
  intensity: { yellow: 4, orange: 6, red: 7.5 },
  fire: { yellow: 3, orange: 4, red: 6 },
};

describe("prévision d'une région", () => {
  it("un seuil atteint compte, et le froid alerte en descendant", () => {
    expect([29.9, 30, 50, 90].map((v) => stepLevel(v, RAIN))).toEqual([1, 2, 3, 4]);
    expect([0.1, 0, -5, -10].map((v) => stepLevel(v, COLD))).toEqual([1, 2, 3, 4]);
  });

  it("classe les provinces de la plus touchée à la moins touchée, avec leur jour", () => {
    const rows = byMeasure([prov("A", [{ tmin: 4 }, { tmin: 1 }]), prov("B", [{ tmin: -6 }, { tmin: 2 }])], "tmin", COLD);
    expect(rows.map((r) => [r.province, r.peak, r.day])).toEqual([["B", -6, 0], ["A", 1, 1]]);
  });

  it("ouvre sur la mesure qui monte le plus haut, sur la pluie quand tout est calme", () => {
    expect(leadMeasure({ provinces: [prov("A", [{}])], thresholds: THRESHOLDS })).toBe("rain");
    expect(leadMeasure({ provinces: [prov("A", [{ rain: 35, gust: 90 }])], thresholds: THRESHOLDS })).toBe("gust");
  });

  it("garde le premier seuil dans le cadre et ne dessine que les bandes visibles", () => {
    const calm = bands([2, 6], RAIN, true);
    expect(calm.lo).toBe(0);
    expect(calm.hi).toBeGreaterThan(30);
    expect(calm.bands.map((b) => b.level)).toEqual([1, 2]);
    const cold = bands([-7, 12], COLD, false);
    expect(cold.lo).toBeLessThan(-7);
    expect(cold.bands.map((b) => b.level)).toEqual([3, 2, 1]);
  });

  it("met en tête l'oued le plus près de déborder", () => {
    const river = (id: string, value: number, level: 1 | 2 | 3 | 4): River => ({ id, site: id, province: "A", unit: "m3/s", steps: { yellow: 100, orange: 200, red: 300 }, days: [{ date: "2027-01-01", value, level }] }) as River;
    expect(byThreat([river("a", 20, 1), river("b", 220, 3), river("c", 80, 1)]).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
});

describe("rangeTicks", () => {
  it("gradue de part et d'autre de zéro", () => {
    expect(rangeTicks(-8, 13)).toEqual([-5, 0, 5, 10]);
    expect(rangeTicks(0, 97)).toEqual([0, 20, 40, 60, 80]);
    expect(rangeTicks(3, 3)).toEqual([3]);
  });
});
