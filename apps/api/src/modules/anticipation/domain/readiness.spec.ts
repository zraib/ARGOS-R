import type { HazardKind, WatchLevel } from "@/modules/anticipation/domain/hazards";
import type { RegionOutlook } from "@/modules/anticipation/domain/outlook";
import { gapsOf, plansFor, rankGaps, type PlanFact, type RegionMeans } from "@/modules/anticipation/domain/readiness";

const DAYS = ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"];
const threat = (hazard: HazardKind, level: WatchLevel, day = 0) => ({ hazard, level, days: [], peak: level > 1 ? { date: DAYS[day], from: DAYS[day], province: "Larache", measure: "rain" as const, value: 60 } : null });
const region = (...hazards: RegionOutlook["hazards"]): RegionOutlook => ({ region: "Souss-Massa", population: 1, level: 1, days: [], hazards });
const plan = (p: Partial<PlanFact> = {}): PlanFact => ({ id: "PL-001", name: "Plan", active: true, triggered: false, hazards: ["flood"], regions: [], ...p });
const ALL: RegionMeans = { hospitals: { sites: 3, declared: 3, beds: 100, free: 40 }, shelters: { sites: 1, places: 200, free: 50 }, units: { total: 4, ready: 2, readyMen: 90 } };
const kinds = (...a: Parameters<typeof gapsOf>) => gapsOf(...a).map((g) => g.kind);

describe("Sommes-nous prêts ?", () => {
  it("rien à traiter tant que l'aléa reste jaune", () => {
    expect(gapsOf(region(threat("flood", 2)), DAYS, { units: { total: 0, ready: 0, readyMen: 0 } }, [])).toEqual([]);
  });

  it("un aléa orange sans plan en vigueur se dit", () => {
    expect(kinds(region(threat("flood", 3)), DAYS, ALL, [plan({ active: false }), plan({ hazards: ["fire"] }), plan({ regions: ["L'Oriental"] })])).toEqual(["no_plan"]);
  });

  it("un plan prêt se propose pour aujourd'hui et demain, pas pour dans quatre jours", () => {
    expect(gapsOf(region(threat("flood", 3, 1)), DAYS, ALL, [plan()])[0]).toMatchObject({ kind: "plan_ready", plan: { id: "PL-001" } });
    expect(kinds(region(threat("flood", 3, 4)), DAYS, ALL, [plan()])).toEqual([]);
    expect(kinds(region(threat("flood", 4, 0)), DAYS, ALL, [plan({ triggered: true })])).toEqual([]);
  });

  it("les moyens manquants se disent une fois par région, pour l'aléa le plus grave", () => {
    const short: RegionMeans = { hospitals: { sites: 2, declared: 2, beds: 100, free: 9 }, shelters: { sites: 0, places: 0, free: 0 }, units: { total: 3, ready: 0, readyMen: 0 } };
    const gaps = gapsOf(region(threat("wind", 3), threat("flood", 4)), DAYS, short, [plan({ hazards: ["flood", "wind"], triggered: true })]);
    expect(gaps.map((g) => [g.kind, g.hazard])).toEqual([["no_ready_unit", "flood"], ["beds_tight", "flood"], ["no_shelter", "flood"]]);
  });

  it("un coup de vent ne demande pas d'abri, un hôpital muet ne dit rien de ses lits", () => {
    const means: RegionMeans = { hospitals: { sites: 2, declared: 0, beds: 0, free: 0 }, shelters: { sites: 0, places: 0, free: 0 } };
    expect(kinds(region(threat("wind", 3)), DAYS, means, [plan({ hazards: ["wind"], triggered: true })])).toEqual([]);
  });

  it("ce que le compte ne lit pas ne produit aucune ligne", () => {
    expect(gapsOf(region(threat("flood", 4)), DAYS, {}, undefined)).toEqual([]);
  });

  it("les plans déclenchés d'abord, et le plus urgent en tête", () => {
    expect(plansFor([plan({ id: "PL-002" }), plan({ id: "PL-009", triggered: true })], "flood", "Souss-Massa").map((p) => p.id)).toEqual(["PL-009", "PL-002"]);
    const base = { kind: "no_plan" as const, region: "A", hazard: "flood" as const };
    expect(rankGaps([{ ...base, level: 3, date: DAYS[0] }, { ...base, level: 4, date: DAYS[3] }, { ...base, level: 4, date: DAYS[1] }]).map((g) => g.date)).toEqual([DAYS[1], DAYS[3], DAYS[0]]);
  });
});
