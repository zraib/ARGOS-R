import type { DayWeather } from "@/modules/anticipation/domain/hazards";
import { WATCH_DAYS, watchBoard, watchDays, type Feeds, type RiverOutlook } from "@/modules/anticipation/domain/outlook";
import type { ProvincePoint } from "@/modules/anticipation/domain/territory";

const NOW = new Date("2027-01-01T12:00:00Z");
const DAYS = watchDays(NOW, "UTC");
const PROVINCES: ProvincePoint[] = [
  { name: "Chefchaouen", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.27, 35.17] },
  { name: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-6.15, 35.19] },
  { name: "Zagora", region: "Drâa-Tafilalet", ll: [-5.84, 30.33] },
];
const day = (date: string, d: Partial<DayWeather> = {}): DayWeather => ({ date, tmax: 20, tmin: 9, rain: 0, rainProb: 5, wind: 12, gust: 25, snow: 0, humidity: 55, ...d });
const calm = (province: string, patch: Record<number, Partial<DayWeather>> = {}) => ({ province, days: DAYS.map((d, i) => day(d, patch[i])) });
const feeds = (f: Partial<Feeds> = {}): Feeds => ({ weather: PROVINCES.map((p) => calm(p.name)), rivers: [], quakes: [], ...f });
const river = (r: Partial<RiverOutlook> = {}): RiverOutlook => ({ id: "r", site: "Oued Loukkos — Ksar El Kébir", ll: [-5.9, 35], unit: "m3/s", steps: { yellow: 100, orange: 200, red: 300 }, days: [], stated: null, ...r });

const region = (f: Feeds, name: string) => watchBoard(f, PROVINCES, NOW).regions.find((r) => r.region === name)!;
const hazard = (f: Feeds, name: string, h: string) => region(f, name).hazards.find((x) => x.hazard === h)!;

describe("Tableau de vigilance", () => {
  it("couvre sept jours, aujourd'hui en tête", () => {
    expect(DAYS).toHaveLength(WATCH_DAYS);
    expect(DAYS[0]).toBe("2027-01-01");
    expect(DAYS[6]).toBe("2027-01-07");
  });

  it("une région prend le niveau de sa province la plus exposée, et la nomme", () => {
    const f = feeds({ weather: [calm("Chefchaouen", { 2: { rain: 74 } }), calm("Larache", { 2: { rain: 55 }, 1: { rain: 35 } }), calm("Zagora")] });
    const rain = hazard(f, "Tanger-Tétouan-Al Hoceïma", "rain");
    expect(rain.level).toBe(3);
    expect(rain.days).toEqual([1, 2, 3, 1, 1, 1, 1]);
    expect(rain.peak).toEqual({ date: DAYS[2], from: DAYS[2], province: "Chefchaouen", measure: "rain", value: 74 });
    expect(region(f, "Drâa-Tafilalet").level).toBe(1);
  });

  it("la plus exposée vient en tête", () => {
    const f = feeds({ weather: [calm("Chefchaouen"), calm("Larache"), calm("Zagora", { 0: { gust: 104 } })] });
    expect(watchBoard(f, PROVINCES, NOW).regions[0].region).toBe("Drâa-Tafilalet");
  });

  it("le froid : la valeur la plus basse est la plus forte", () => {
    const f = feeds({ weather: [calm("Chefchaouen", { 0: { tmin: -6 } }), calm("Larache", { 0: { tmin: -8 } }), calm("Zagora")] });
    expect(hazard(f, "Tanger-Tétouan-Al Hoceïma", "cold").peak).toMatchObject({ province: "Larache", measure: "tmin", value: -8 });
  });

  it("un oued se lit à la province la plus proche, sur ses propres seuils", () => {
    const f = feeds({ rivers: [river({ days: [{ date: DAYS[0], value: 80 }, { date: DAYS[3], value: 340 }] })] });
    const flood = hazard(f, "Tanger-Tétouan-Al Hoceïma", "flood");
    expect(flood.level).toBe(4);
    expect(flood.peak).toMatchObject({ date: DAYS[3], province: "Larache", value: 340, site: "Oued Loukkos — Ksar El Kébir" });
  });

  it("un oued sans seuil ne conclut pas ; un niveau donné sans série vaut pour aujourd'hui", () => {
    expect(hazard(feeds({ rivers: [river({ steps: null, days: [{ date: DAYS[0], value: 900 }] })] }), "Tanger-Tétouan-Al Hoceïma", "flood").level).toBeNull();
    const stated = hazard(feeds({ rivers: [river({ stated: { level: 3, value: null } })] }), "Tanger-Tétouan-Al Hoceïma", "flood");
    expect(stated.days[0]).toBe(3);
    expect(stated.peak).toMatchObject({ date: DAYS[0], value: null });
  });

  it("un séisme ne compte que pour aujourd'hui : il ne se prévoit pas", () => {
    const f = feeds({ quakes: [{ id: "q", time: "2027-01-01T02:00:00Z", mag: 6.1, depth: 10, place: "STRAIT OF GIBRALTAR", ll: [-5.3, 35.1] }] });
    const quake = hazard(f, "Tanger-Tétouan-Al Hoceïma", "quake");
    expect(quake.level).toBe(3);
    expect(quake.days.slice(1)).toEqual([null, null, null, null, null, null]);
    expect(quake.peak).toMatchObject({ measure: "intensity", site: "STRAIT OF GIBRALTAR" });
  });

  it("une source muette rend des cases vides, jamais vertes", () => {
    const silent = watchBoard({ weather: null, rivers: null, quakes: null }, PROVINCES, NOW);
    expect(silent.regions.every((r) => r.level === null && r.hazards.every((h) => h.level === null))).toBe(true);
    const some = region(feeds({ weather: null }), "Drâa-Tafilalet");
    expect(some.hazards.find((h) => h.hazard === "rain")!.level).toBeNull();
    expect(some.hazards.find((h) => h.hazard === "quake")!.level).toBe(1);
  });

  it("le feu n'est pas suivi dans une région sans forêt", () => {
    expect(region(feeds(), "Drâa-Tafilalet").hazards.map((h) => h.hazard)).not.toContain("fire");
    expect(region(feeds(), "Tanger-Tétouan-Al Hoceïma").hazards.map((h) => h.hazard)).toContain("fire");
  });

  it("la carte ne porte que les aléas au-dessus du vert", () => {
    const f = feeds({ weather: [calm("Chefchaouen", { 2: { rain: 74 } }), calm("Larache"), calm("Zagora")] });
    const points = watchBoard(f, PROVINCES, NOW).provinces;
    expect(points.find((p) => p.province === "Chefchaouen")!.alerts.map((a) => a.hazard)).toEqual(["rain"]);
    expect(points.find((p) => p.province === "Larache")!.alerts).toEqual([]);
    expect(points.find((p) => p.province === "Larache")!.days[0]).toBe(1);
  });

  it("une prévision d'hier gardée en cache ne décale pas les jours", () => {
    const stale = { province: "Zagora", days: [day("2026-12-31", { gust: 120 }), ...DAYS.slice(0, 6).map((d) => day(d))] };
    const wind = hazard(feeds({ weather: [stale] }), "Drâa-Tafilalet", "wind");
    expect(wind.days).toEqual([1, 1, 1, 1, 1, 1, null]);
  });
});
