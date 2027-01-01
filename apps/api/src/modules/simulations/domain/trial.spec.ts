// ============================================================================
// IRIS — l'épreuve des moyens : deux quantités et leur différence (ADR 0100)
// ============================================================================

import { EMPTY_TOLL } from "@/modules/simulations/domain/scenarios";
import { holds, needsOf, trialOf, type MeansFact, type MeansReach } from "@/modules/simulations/domain/trial";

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
