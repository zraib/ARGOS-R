// ============================================================================
// IRIS — l'épreuve des moyens : deux quantités et leur différence (ADR 0100)
// ============================================================================

import { EMPTY_TOLL } from "@/modules/simulations/domain/scenarios";
import { holds, needsOf, reportOf, trialOf, TRIAL_REPORT_LIMITS, type MeansFact, type MeansReach } from "@/modules/simulations/domain/trial";

const ALL: MeansReach = { hospitals: true, shelters: true, morgues: true, units: true };
const REGION = "Marrakech-Safi";

const hospital = (id: string, free: number, rea: number, region = REGION, counted = true): MeansFact => ({
  kind: "hospital", id, name: id, region, free, total: free + 10, freeIntensive: rea, counted,
});
const shelter = (id: string, free: number, region = REGION): MeansFact => ({ kind: "shelter", id, name: id, region, free, total: free, counted: true });
const morgue = (id: string, free: number, region = REGION): MeansFact => ({ kind: "morgue", id, name: id, region, free, total: free, counted: true });
const unit = (id: string, ready: boolean, region = REGION): MeansFact => ({ kind: "unit", id, name: id, region, free: ready ? 120 : 0, total: 120, counted: true });

const toll = { ...EMPTY_TOLL, injured: 300, urgent: 40, dead: 50, sheltered: 1_000, units: 5 };

describe("Ce que le bilan posé demande", () => {
  it("un blessé un lit, une urgence une place de réanimation, un mort un emplacement, un hébergé une place", () => {
    expect(needsOf(toll)).toEqual({ beds: 300, intensive: 40, morgue: 50, shelter: 1_000, units: 5 });
  });
});

describe("L'épreuve compare la région, puis le pays", () => {
  const means = [
    hospital("H1", 120, 12),
    hospital("H2", 60, 4),
    hospital("H9", 400, 30, "Casablanca-Settat"),
    shelter("AB-01", 600),
    shelter("AB-09", 2_000, "Souss-Massa"),
    morgue("M1", 20),
    unit("U1", true),
    unit("U2", false),
    unit("U7", true, "Souss-Massa"),
  ];

  it("dit ce qui manque dans la région et ce qui manque dans le pays", () => {
    const lines = trialOf(toll, means, REGION, ALL).lines;
    const beds = lines.find((l) => l.key === "beds")!;
    expect(beds).toMatchObject({ need: 300, region: 180, country: 580, gapRegion: 120, gapCountry: 0 });
    const shelters = lines.find((l) => l.key === "shelter")!;
    expect(shelters).toMatchObject({ need: 1_000, region: 600, gapRegion: 400, gapCountry: 0 });
    const morgues = lines.find((l) => l.key === "morgue")!;
    expect(morgues).toMatchObject({ need: 50, region: 20, gapRegion: 30, gapCountry: 30 });
  });

  it("une unité prête compte pour une, une unité non prête pour rien", () => {
    const units = trialOf(toll, means, REGION, ALL).lines.find((l) => l.key === "units")!;
    expect(units).toMatchObject({ need: 5, region: 1, country: 2, gapRegion: 4, gapCountry: 3 });
  });

  it("le scénario ne tient pas dès qu'un besoin n'est pas couvert dans le pays", () => {
    expect(holds(trialOf(toll, means, REGION, ALL))).toBe(false);
    expect(holds(trialOf({ ...EMPTY_TOLL, injured: 10 }, means, REGION, ALL))).toBe(true);
  });
});

describe("Ce qui n'a rien déclaré n'est pas disponible", () => {
  it("un hôpital muet ne compte pas, et il est compté comme muet", () => {
    const line = trialOf(toll, [hospital("H1", 120, 12), hospital("H2", 300, 40, REGION, false)], REGION, ALL).lines.find((l) => l.key === "beds")!;
    expect(line).toMatchObject({ region: 120, counted: 1, silent: 1 });
  });
});

describe("Un registre que le compte ne lit pas", () => {
  it("n'a pas de ligne, et ne vaut pas zéro", () => {
    const trial = trialOf(toll, [hospital("H1", 120, 12)], REGION, { hospitals: true, shelters: false, morgues: false, units: true });
    expect(trial.lines.map((l) => l.key)).toEqual(["beds", "intensive", "units"]);
    expect(trial.unread).toEqual(["shelter", "morgue"]);
  });
});

describe("Le rapport d'une épreuve dit où sont les moyens (ADR 0107)", () => {
  const means = [
    hospital("H1", 120, 12),
    hospital("H2", 60, 0),
    hospital("H3", 0, 0),
    hospital("H4", 500, 60, REGION, false),
    hospital("H8", 90, 9, "Souss-Massa"),
    hospital("H9", 400, 30, "Casablanca-Settat"),
    shelter("AB-01", 600),
    shelter("AB-09", 2_000, "Souss-Massa"),
    morgue("M1", 20),
    unit("U1", true),
    unit("U2", false),
    unit("U7", true, "Souss-Massa"),
  ];

  it("reprend l'épreuve telle quelle, avec la région et le bilan posés", () => {
    const report = reportOf(toll, means, REGION, ALL);
    expect(report.region).toBe(REGION);
    expect(report.toll).toEqual(toll);
    expect(report.trial).toEqual(trialOf(toll, means, REGION, ALL));
    // Dit par l'appelant : le compte voit-il tous les moyens ?
    expect(report.partial).toBe(false);
    expect(reportOf(toll, means, REGION, ALL, true).partial).toBe(true);
  });

  it("nomme les moyens de la région qui répondent à chaque besoin, les mieux pourvus d'abord", () => {
    const { holders } = reportOf(toll, means, REGION, ALL);
    expect(holders.filter((h) => h.key === "beds")).toEqual([
      { key: "beds", kind: "hospital", id: "H1", name: "H1", free: 120 },
      { key: "beds", kind: "hospital", id: "H2", name: "H2", free: 60 },
    ]);
    // Un hôpital sans place de réanimation ne répond pas à l'urgence absolue.
    expect(holders.filter((h) => h.key === "intensive").map((h) => h.id)).toEqual(["H1"]);
    expect(holders.filter((h) => h.key === "units")).toEqual([{ key: "units", kind: "unit", id: "U1", name: "U1", free: 1 }]);
  });

  it("nomme un moyen avec sa ville, quand sa fiche la porte", () => {
    const twins = [{ ...hospital("H1", 80, 4), name: "Hôpital Mohammed V", town: "Safi" }, { ...hospital("H2", 60, 2), name: "Hôpital Mohammed V", town: "Essaouira" }, hospital("H3", 10, 0)];
    const { holders } = reportOf({ ...EMPTY_TOLL, injured: 500 }, twins, REGION, ALL);
    expect(holders.map((h) => h.town)).toEqual(["Safi", "Essaouira", undefined]);
    expect("town" in holders[2]).toBe(false);
  });

  it("ne nomme ni un moyen plein, ni un moyen qui n'a rien déclaré", () => {
    const ids = reportOf(toll, means, REGION, ALL).holders.map((h) => h.id);
    expect(ids).not.toContain("H3");
    expect(ids).not.toContain("H4");
    expect(ids).not.toContain("U2");
  });

  it("dit quelles régions peuvent renforcer, pour les seuls besoins que la région ne couvre pas", () => {
    const { elsewhere } = reportOf(toll, means, REGION, ALL);
    expect(elsewhere.filter((e) => e.key === "beds")).toEqual([
      { key: "beds", region: "Casablanca-Settat", free: 400 },
      { key: "beds", region: "Souss-Massa", free: 90 },
    ]);
    expect(elsewhere.filter((e) => e.key === "shelter")).toEqual([{ key: "shelter", region: "Souss-Massa", free: 2_000 }]);
    // Aucune autre région n'a d'emplacement de morgue : le manque reste entier, sans renfort à nommer.
    expect(elsewhere.filter((e) => e.key === "morgue")).toEqual([]);
    // Un besoin que la région couvre n'appelle aucun renfort.
    const covered = reportOf({ ...EMPTY_TOLL, injured: 100 }, means, REGION, ALL);
    expect(covered.elsewhere).toEqual([]);
    expect(covered.holders.map((h) => h.key)).toEqual(["beds", "beds"]);
  });

  it("un besoin que le bilan ne demande pas ne nomme rien", () => {
    const report = reportOf({ ...EMPTY_TOLL, dead: 10 }, means, REGION, ALL);
    expect(new Set(report.holders.map((h) => h.key))).toEqual(new Set(["morgue"]));
    expect(reportOf(EMPTY_TOLL, means, REGION, ALL)).toMatchObject({ holders: [], elsewhere: [] });
  });

  it("nomme au plus cinq moyens et trois régions par besoin", () => {
    const many = [
      ...Array.from({ length: 9 }, (_, i) => hospital(`H${i}`, 10 + i, 1)),
      ...["Souss-Massa", "Casablanca-Settat", "Oriental", "Drâa-Tafilalet", "Fès-Meknès"].map((r, i) => hospital(`X${i}`, 50 + i, 0, r)),
    ];
    const report = reportOf({ ...EMPTY_TOLL, injured: 900 }, many, REGION, ALL);
    expect(report.holders).toHaveLength(TRIAL_REPORT_LIMITS.holders);
    expect(report.holders.map((h) => h.id)).toEqual(["H8", "H7", "H6", "H5", "H4"]);
    expect(report.elsewhere.map((e) => e.region)).toEqual(["Fès-Meknès", "Drâa-Tafilalet", "Oriental"]);
  });

  it("un registre que le compte ne lit pas ne nomme aucun de ses moyens", () => {
    const report = reportOf(toll, means, REGION, { hospitals: false, shelters: true, morgues: true, units: true });
    expect(report.holders.some((h) => h.kind === "hospital")).toBe(false);
    expect(report.elsewhere.some((e) => e.key === "beds" || e.key === "intensive")).toBe(false);
    expect(report.trial.unread).toEqual(["hospital"]);
  });
});
