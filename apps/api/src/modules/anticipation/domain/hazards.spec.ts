import { THRESHOLDS, fireConditions, highest, levelOf, weatherFindings, worst, type DayWeather } from "@/modules/anticipation/domain/hazards";

const day = (d: Partial<DayWeather> = {}): DayWeather => ({ date: "2027-01-02", tmax: 20, tmin: 9, rain: 0, rainProb: 5, wind: 12, gust: 25, snow: 0, humidity: 55, ...d });

describe("Niveaux de vigilance", () => {
  it("change de niveau exactement au seuil", () => {
    expect([29.9, 30, 50, 89.9, 90].map((v) => levelOf(v, THRESHOLDS.rain))).toEqual([1, 2, 3, 3, 4]);
    expect([84, 85, 100].map((v) => levelOf(v, THRESHOLDS.gust))).toEqual([2, 3, 4]);
  });

  it("le froid monte quand la température baisse", () => {
    expect([1, 0, -5, -10].map((v) => levelOf(v, THRESHOLDS.tmin))).toEqual([1, 2, 3, 4]);
  });

  it("une valeur absente n'est pas verte", () => {
    expect(levelOf(null, THRESHOLDS.rain)).toBeNull();
    expect(levelOf(Number.NaN, THRESHOLDS.rain)).toBeNull();
    expect(highest([null, null])).toBeNull();
    expect(highest([null, 1, 3])).toBe(3);
  });

  it("le feu demande les trois conditions à la fois, et jamais sous la pluie", () => {
    expect(fireConditions(day({ tmax: 34, humidity: 20, wind: 18 }))).toBe(2);
    expect(fireConditions(day({ tmax: 34, humidity: 20, wind: 32 }))).toBe(3);
    expect(fireConditions(day({ tmax: 41, humidity: 12, wind: 50 }))).toBe(6);
    expect(fireConditions(day({ tmax: 41, humidity: 12, wind: 50, rain: 4 }))).toBe(0);
    expect(fireConditions(day({ humidity: null }))).toBeNull();
  });

  it("range chaque mesure sous son aléa, et ne suit pas le feu là où il n'y a pas de forêt", () => {
    const hot = day({ tmax: 43, humidity: 14, wind: 35, tmin: 24 });
    const found = weatherFindings(hot, true);
    expect(found.find((f) => f.hazard === "heat")).toMatchObject({ measure: "tmax", value: 43, level: 3 });
    expect(found.find((f) => f.hazard === "fire")).toMatchObject({ value: 5, level: 3 });
    expect(weatherFindings(hot, false).some((f) => f.hazard === "fire")).toBe(false);
  });

  it("une neige forte l'emporte sur un froid léger", () => {
    const cold = weatherFindings(day({ tmin: -2, snow: 40 }), true).filter((f) => f.hazard === "cold");
    expect(worst(cold)).toMatchObject({ measure: "snow", level: 4 });
  });
});
