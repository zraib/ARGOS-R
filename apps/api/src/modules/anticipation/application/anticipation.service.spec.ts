import { AnticipationService, WatchNotFoundError, type WatchReader } from "@/modules/anticipation/application/anticipation.service";
import type { DayWeather } from "@/modules/anticipation/domain/hazards";
import { watchDays } from "@/modules/anticipation/domain/outlook";
import type { PlanFact } from "@/modules/anticipation/domain/readiness";
import { emptyVigil, type VigilState, type Warning } from "@/modules/anticipation/domain/vigil";
import type { HazardFeeds, SiteFact } from "@/modules/anticipation/ports/anticipation.ports";

const NOW = new Date("2027-01-01T12:00:00Z");
const DAYS = watchDays(NOW);
const NORTH = "Tanger-Tétouan-Al Hoceïma";
const PROVINCES = [
  { name: "Larache", region: NORTH, ll: [-6.15, 35.19] as [number, number] },
  { name: "Al Haouz", region: "Marrakech-Safi", ll: [-8.0, 31.3] as [number, number] },
];
const day = (date: string, d: Partial<DayWeather> = {}): DayWeather => ({ date, tmax: 20, tmin: 9, rain: 0, rainProb: 5, wind: 12, gust: 25, snow: 0, humidity: 55, ...d });
const site = (kind: SiteFact["kind"], id: string, over: Partial<SiteFact> = {}): SiteFact => ({ kind, id, name: id, town: "Larache", region: NORTH, ll: [-6.1, 35.2], total: 100, free: 50, counted: true, ...over });
const QUAKE = { id: "q1", time: "2027-01-01T08:00:00Z", mag: 6.3, depth: 14, place: "MOROCCO", ll: [-8.4, 31.05] as [number, number] };

function station({ rain = 0, quakes = [QUAKE], sites = [site("hospital", "H1"), site("unit", "U1", { total: 80 }), site("shelter", "S1")], plans = [] as PlanFact[], state = emptyVigil(), down = false } = {}) {
  const now = { rain, down };
  const feeds: HazardFeeds = {
    weather: async () => (now.down ? { ok: false, at: null, data: null } : { ok: true, at: NOW.toISOString(), data: PROVINCES.map((p) => ({ province: p.name, days: DAYS.map((d, i) => day(d, p.name === "Larache" && i === 2 ? { rain: now.rain } : {})) })) }),
    rivers: async () => ({ ok: true, at: NOW.toISOString(), data: [{ id: "r", site: "Oued Loukkos", ll: [-5.9, 35], unit: "m3/s", steps: { yellow: 100, orange: 200, red: 300 }, days: [{ date: DAYS[0], value: 40 }, { date: "2026-12-31", value: 30 }], stated: null }] }),
    quakes: async () => ({ ok: true, at: NOW.toISOString(), data: quakes }),
  };
  const saved: VigilState[] = [];
  const warned: Warning[][] = [];
  const calls = { changed: 0, stopped: 0, ticks: [] as number[] };
  const service = new AnticipationService(
    feeds,
    { provinces: () => PROVINCES },
    { sites: () => sites, plans: () => plans, operations: () => [{ id: "I1", title: "Séisme d'Al Haouz", ll: [-8.3, 31.1] }, { id: "I2", title: "Loin", ll: [-5, 35] }] },
    { of: (key) => (key === "beds" ? Array.from({ length: 48 }, (_, i) => ({ at: new Date(NOW.getTime() - (47 - i) * 900_000).toISOString(), total: 100, used: 40 + i })) : []) },
    { load: () => state, save: (s) => saved.push(s) },
    { warn: (w) => warned.push([...w]), changed: () => { calls.changed += 1; } },
    { now: () => NOW, every: (ms) => { calls.ticks.push(ms); return () => { calls.stopped += 1; }; } },
  );
  return { service, now, saved, warned, calls };
}
const ALL: WatchReader = { hospitals: true, shelters: true, units: true, plans: true, sees: () => true, reaches: () => true, civil: false, series: () => true };
const reader = (over: Partial<WatchReader> = {}): WatchReader => ({ ...ALL, ...over });

describe("Service d'anticipation : le tableau", () => {
  it("rapproche l'aléa des moyens et des plans de la région, et dit ce qui manque", async () => {
    const { service } = station({ rain: 74, quakes: [], sites: [site("hospital", "H1", { free: 5 }), site("unit", "U1", { counted: false })] });
    const view = await service.watch(ALL);
    const north = view.regions[0];
    expect(north).toMatchObject({ region: NORTH, level: 3, means: { hospitals: { beds: 100, free: 5 }, units: { total: 1, ready: 0 } } });
    expect(view.gaps.map((g) => g.kind)).toEqual(["no_plan", "no_ready_unit", "beds_tight", "no_shelter"]);
    expect(view.feeds.every((f) => f.ok)).toBe(true);
  });

  it("une part fermée au compte est absente, et n'invente aucun manque", async () => {
    const { service } = station({ rain: 74, quakes: [], sites: [] });
    const view = await service.watch(reader({ hospitals: false, units: false, shelters: false, plans: false }));
    expect(view.regions[0].means).toEqual({});
    expect(view.regions[0].cover).toBeUndefined();
    expect(view.gaps).toEqual([]);
  });

  it("un moyen invisible au compte n'est ni compté ni nommé", async () => {
    const { service } = station({ rain: 74 });
    const view = await service.watch(reader({ sees: (kind) => kind !== "unit" }));
    expect(view.regions.find((r) => r.region === NORTH)!.means.units).toMatchObject({ total: 0 });
    const impact = await service.impact("q1", reader({ sees: () => false }));
    expect(impact.sites).toEqual([]);
  });

  it("un plan déclenché couvre l'aléa : plus rien à traiter de ce côté", async () => {
    const plans: PlanFact[] = [{ id: "P", name: "Pluies du Nord", active: true, triggered: true, hazards: ["rain"], regions: [NORTH] }];
    const view = await station({ rain: 74, quakes: [], plans }).service.watch(ALL);
    expect(view.regions[0].cover).toEqual([{ hazard: "rain", plans: [{ id: "P", name: "Pluies du Nord", triggered: true }] }]);
    expect(view.gaps.filter((g) => g.kind === "no_plan" || g.kind === "plan_ready")).toEqual([]);
  });

  it("une source muette rend des cases vides, pas des cases vertes", async () => {
    const view = await station({ down: true, quakes: [] }).service.watch(ALL);
    expect(view.regions[0].hazards.find((h) => h.hazard === "rain")!.level).toBeNull();
    expect(view.feeds.find((f) => f.source === "weather")).toEqual({ source: "weather", ok: false, at: null });
  });
});

describe("Service d'anticipation : une région, un séisme, les capacités", () => {
  it("la prévision d'une région a ses provinces et ses oueds, sur les seuls jours couverts", async () => {
    const view = await station().service.forecast(NORTH);
    expect(view.provinces.map((p) => p.province)).toEqual(["Larache"]);
    expect(view.rivers).toEqual([expect.objectContaining({ id: "r", province: "Larache", days: [{ date: DAYS[0], value: 40, level: 1 }] })]);
  });

  it("refuse une région ou un séisme inconnus", async () => {
    const { service } = station();
    await expect(service.forecast("Atlantide")).rejects.toThrow(WatchNotFoundError);
    await expect(service.impact("q9", ALL)).rejects.toThrow(WatchNotFoundError);
  });

  it("un séisme montre les provinces, les moyens et les opérations à portée, et les répliques", async () => {
    const { service } = station({ sites: [site("hospital", "PRES", { ll: [-8.0, 31.3] }), site("hospital", "LOIN", { ll: [-5, 35] }), site("shelter", "SANS", { ll: undefined })] });
    const view = await service.impact("q1", reader({ units: false }));
    expect(view.quake).toMatchObject({ province: "Al Haouz", region: "Marrakech-Safi" });
    expect(view.provinces.map((p) => p.province)).toEqual(["Al Haouz"]);
    expect(view.sites.map((s) => s.id)).toEqual(["PRES"]);
    expect(view.kinds).toEqual(["hospital", "shelter"]);
    expect(view.operations.map((o) => o.id)).toEqual(["I1"]);
    expect(view.aftershocks.map((a) => a.mag)).toEqual([4, 5, 6, 6.3]);
    expect(view.plans).toEqual([]);
  });

  it("ne nomme pas une opération que le compte ne suit pas", async () => {
    expect((await station().service.impact("q1", reader({ reaches: () => false, plans: false })))).toMatchObject({ operations: [] });
  });

  it("projette les séries ouvertes au compte, et dit quand les relevés manquent", () => {
    const view = station().service.projections(reader({ series: (k) => k !== "morgues" }));
    expect(view.series.map((s) => [s.key, s.projection === null])).toEqual([["beds", false], ["icu", true], ["shelters", true]]);
    expect(view.series[0].projection!.perHour).toBeCloseTo(4, 1);
  });
});

describe("Service d'anticipation : la vigie", () => {
  it("prévient d'une montée, note le changement, et ne se répète pas", async () => {
    const { service, now, warned, saved, calls } = station({ quakes: [] });
    await service.round();
    expect(warned).toEqual([]);
    now.rain = 95;
    await service.round();
    await service.round();
    expect(warned).toHaveLength(1);
    expect(warned[0]).toEqual([expect.objectContaining({ region: NORTH, hazard: "rain", level: 4 })]);
    expect((await service.watch(ALL)).changes).toEqual([expect.objectContaining({ hazard: "rain", from: 1, to: 4, date: DAYS[2], province: "Larache" })]);
    expect(saved).toHaveLength(2);
    expect(calls.changed).toBe(2);
  });

  it("une source qui se tait n'est pas une baisse", async () => {
    const { service, now } = station({ rain: 95, quakes: [] });
    await service.round();
    now.down = true;
    await service.round();
    expect((await service.watch(ALL)).changes).toEqual([]);
  });

  it("passe au démarrage puis toutes les vingt minutes, une seule ronde à la fois", () => {
    const { service, calls } = station();
    service.start();
    service.start();
    expect(calls.ticks).toEqual([20 * 60_000]);
    service.halt();
    expect(calls.stopped).toBe(1);
  });
});
