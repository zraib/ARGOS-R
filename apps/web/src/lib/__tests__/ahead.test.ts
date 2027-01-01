import { describe, expect, it } from "vitest";
import { aheadOf, operationsAhead, threatened, worstOf, worstOn } from "@/lib/anticipation/ahead";
import type { Level, ProvinceOutlook, RegionWatch, WatchView } from "@/lib/anticipation/vigilance";

const DAYS = ["2027-01-01", "2027-01-02", "2027-01-03"];
const province = (name: string, region: string, ll: [number, number], alerts: ProvinceOutlook["alerts"], known = true): ProvinceOutlook => ({
  province: name,
  region,
  ll,
  alerts,
  days: DAYS.map((_, i) => (known ? (Math.max(1, ...alerts.map((a) => a.days[i] ?? 1)) as Level) : null)),
});
const region = (name: string, hazards: RegionWatch["hazards"]): RegionWatch => ({ region: name, population: 1, level: null, days: [], hazards, means: {} });

const view = {
  days: DAYS,
  provinces: [
    province("Taza", "Fès-Meknès", [-4.01, 34.21], [{ hazard: "cold", days: [2, 2, 2] }, { hazard: "wind", days: [1, 3, 2] }, { hazard: "rain", days: [1, 1, 3] }]),
    province("Safi", "Marrakech-Safi", [-9.23, 32.3], []),
    province("Tiznit", "Souss-Massa", [-9.73, 29.7], [{ hazard: "flood", days: [1, 4, 4] }]),
    province("Dakhla", "Dakhla", [-15.9, 23.7], [], false),
  ],
  regions: [
    region("Fès-Meknès", [{ hazard: "wind", level: 3, days: [1, 3, 2], peak: { date: DAYS[1], from: DAYS[1], province: "Taza", measure: "gust", value: 88 } }, { hazard: "rain", level: 3, days: [1, 1, 3], peak: { date: DAYS[2], from: DAYS[2], province: "Sefrou", measure: "rain", value: 61 } }]),
    region("Souss-Massa", []),
  ],
} as unknown as WatchView;

const op = (id: string, type: string, ll: [number, number]) => ({ id, type, ll });
const fire = op("INC-1", "wildfire", [-4.1, 34.1]);

describe("ce qui s'annonce au lieu d'une opération", () => {
  it("lit la province la plus proche ; ce qui complique l'opération passe d'abord", () => {
    const a = aheadOf(fire, view)!;
    expect(a).toMatchObject({ province: "Taza", region: "Fès-Meknès", level: 3 });
    expect(a.hazards.map((h) => [h.hazard, h.level, h.from, h.worsens])).toEqual([
      ["wind", 3, 1, true],
      ["rain", 3, 2, false],
      ["cold", 2, 0, false],
    ]);
  });

  it("la même province, une autre nature : un glissement de terrain craint la pluie", () => {
    expect(aheadOf(op("INC-2", "landslide", [-4.1, 34.1]), view)!.hazards[0]).toMatchObject({ hazard: "rain", worsens: true });
  });

  it("la mesure n'est donnée que si c'est cette province qui la porte", () => {
    const a = aheadOf(fire, view)!;
    expect(a.hazards.find((h) => h.hazard === "wind")!.peak?.value).toBe(88);
    expect(a.hazards.find((h) => h.hazard === "rain")!.peak).toBeNull();
  });

  it("sans donnée, la province est inconnue et non calme", () => {
    expect(aheadOf(op("INC-3", "flood", [-15.8, 23.8]), view)).toMatchObject({ level: null, hazards: [] });
    expect(aheadOf(op("INC-4", "flood", [-9.2, 32.3]), view)).toMatchObject({ level: 1, hazards: [] });
    expect(aheadOf(fire, { ...view, provinces: [] })).toBeNull();
  });

  it("un jour donné : l'aléa le plus grave de ce jour, rien quand tout est vert", () => {
    const a = aheadOf(fire, view)!;
    expect(worstOn(a, 0)).toEqual({ hazard: "cold", level: 2 });
    expect(worstOn(a, 2)).toEqual({ hazard: "rain", level: 3 });
    expect(worstOn(aheadOf(op("INC-4", "flood", [-9.2, 32.3]), view)!, 0)).toBeNull();
  });
});

describe("toutes les opérations", () => {
  const list = operationsAhead([op("INC-4", "flood", [-9.2, 32.3]), fire, op("INC-5", "epidemic", [-9.7, 29.8]), op("INC-3", "flood", [-15.8, 23.8])], view);

  it("de la plus menacée à la moins menacée, l'inconnue en dernier", () => {
    expect(list.map((x) => x.op.id)).toEqual(["INC-5", "INC-1", "INC-4", "INC-3"]);
  });

  it("menacée : à partir de l'orange ; la ligne montre l'aléa le plus grave", () => {
    expect(threatened(list).map((x) => x.op.id)).toEqual(["INC-5", "INC-1"]);
    expect(worstOf(list[0].ahead)).toMatchObject({ hazard: "flood", level: 4, from: 1, worsens: false });
  });
});
