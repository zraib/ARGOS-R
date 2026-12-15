import { describe, expect, it } from "vitest";
import {
  NO_FILTER,
  STAGE_MOVES,
  canRetriage,
  countByColor,
  countByStage,
  filterVictims,
  filtering,
  historyRows,
  knownDestinations,
  nextStages,
  pointName,
  pointNameTaken,
  pointSummary,
  retriageColors,
  tagTaken,
  type TriageEvent,
  type TriagePoint,
  type TriageVictim,
} from "@/lib/triage";

const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();
const ev = (kind: TriageEvent["kind"], min: number, extra: Partial<TriageEvent> = {}): TriageEvent => ({
  kind,
  at: at(min),
  by: "m.bennani",
  byName: "Méd. Cne. H. Bennani",
  ...extra,
});

function fiche(id: string, over: Partial<TriageVictim> = {}): TriageVictim {
  return {
    id,
    tag: `T-${id.slice(3)}`,
    color: "red",
    pointId: "TP-1",
    stage: "site",
    destination: "",
    note: "",
    triagedAt: at(0),
    updatedAt: at(0),
    history: [ev("tagged", 0, { color: over.color ?? "red" })],
    ...over,
  };
}

function point(id: string, name: string, open = true): TriagePoint {
  return { id, name, open, createdAt: at(0), by: "m.bennani", byName: "Méd. Cne. H. Bennani", updatedAt: at(0) };
}

const liste: TriageVictim[] = [
  fiche("TV-1"),
  fiche("TV-2", { color: "yellow", stage: "evacuating", destination: "HM Avicenne" }),
  fiche("TV-3", { color: "green", stage: "released", note: "Contusions, marche seul." }),
  fiche("TV-4", { color: "green", pointId: "TP-2", stage: "hospital", destination: "HMC Amizmiz" }),
  fiche("TV-5", { color: "black" }),
  fiche("TV-6", { color: "yellow", stage: "hospital", destination: "hm avicenne" }),
];

describe("triage — comptes", () => {
  it("compte par catégorie et par étape, zéro compris", () => {
    expect(countByColor(liste)).toEqual({ red: 1, yellow: 2, green: 2, black: 1 });
    expect(countByStage(liste)).toEqual({ site: 2, evacuating: 1, hospital: 2, released: 1 });
    expect(countByColor([])).toEqual({ red: 0, yellow: 0, green: 0, black: 0 });
  });

  it("résume un point : triées là, par catégorie, et encore sur place", () => {
    expect(pointSummary("TP-1", liste)).toEqual({ total: 5, byColor: { red: 1, yellow: 2, green: 1, black: 1 }, onSite: 2 });
    expect(pointSummary("TP-9", liste).total).toBe(0);
  });
});

describe("triage — filtres", () => {
  it("sans filtre, tout ; chaque critère réduit", () => {
    expect(filterVictims(liste, NO_FILTER)).toHaveLength(6);
    expect(filtering(NO_FILTER)).toBe(false);
    expect(filterVictims(liste, { ...NO_FILTER, color: "green" }).map((v) => v.id)).toEqual(["TV-3", "TV-4"]);
    expect(filterVictims(liste, { ...NO_FILTER, stage: "hospital" }).map((v) => v.id)).toEqual(["TV-4", "TV-6"]);
    expect(filterVictims(liste, { ...NO_FILTER, pointId: "TP-2" }).map((v) => v.id)).toEqual(["TV-4"]);
    expect(filtering({ ...NO_FILTER, query: " " })).toBe(false);
  });

  it("la recherche ignore accents et casse, et lit l'étiquette, la destination, l'observation", () => {
    expect(filterVictims(liste, { ...NO_FILTER, query: "avicenne" }).map((v) => v.id)).toEqual(["TV-2", "TV-6"]);
    expect(filterVictims(liste, { ...NO_FILTER, query: "t-5" }).map((v) => v.id)).toEqual(["TV-5"]);
    expect(filterVictims(liste, { ...NO_FILTER, query: "CONTUSIONS" }).map((v) => v.id)).toEqual(["TV-3"]);
  });
});

describe("triage — étiquettes et points", () => {
  it("une étiquette prise se reconnaît sans la casse ni les blancs de bord", () => {
    expect(tagTaken(liste, " t-1 ")?.id).toBe("TV-1");
    expect(tagTaken(liste, "T-99")).toBeNull();
    expect(tagTaken(liste, "  ")).toBeNull();
  });

  it("un nom de point n'est pris que par un AUTRE point OUVERT", () => {
    const points = [point("TP-1", "PMA Amizmiz"), point("TP-2", "PMA Asni", false)];
    expect(pointNameTaken(points, "pma  amizmiz")).toBe(true);
    expect(pointNameTaken(points, "PMA Amizmiz", "TP-1")).toBe(false);
    expect(pointNameTaken(points, "PMA Asni")).toBe(false);
    expect(pointName(points, "TP-2")).toBe("PMA Asni");
    expect(pointName(points, "TP-9")).toBe("TP-9");
  });
});

describe("triage — gestes permis (mêmes règles que le serveur)", () => {
  it("les passages suivent la table du serveur ; rien pour un décès ni une victime partie", () => {
    expect(STAGE_MOVES).toEqual({ site: ["evacuating", "released"], evacuating: ["hospital", "site"], hospital: [], released: [] });
    expect(nextStages({ stage: "site", color: "red" })).toEqual(["evacuating", "released"]);
    expect(nextStages({ stage: "evacuating", color: "yellow" })).toEqual(["hospital", "site"]);
    expect(nextStages({ stage: "site", color: "black" })).toEqual([]);
    expect(nextStages({ stage: "hospital", color: "red" })).toEqual([]);
  });

  it("le nouveau tri se fait sur site ou en route ; en route, pas de catégorie noire", () => {
    expect(canRetriage({ stage: "site" })).toBe(true);
    expect(canRetriage({ stage: "evacuating" })).toBe(true);
    expect(canRetriage({ stage: "hospital" })).toBe(false);
    expect(canRetriage({ stage: "released" })).toBe(false);
    expect(retriageColors({ stage: "site" })).toEqual(["red", "yellow", "green", "black"]);
    expect(retriageColors({ stage: "evacuating" })).toEqual(["red", "yellow", "green"]);
  });
});

describe("triage — saisie et historique", () => {
  it("les destinations déjà employées viennent les plus fréquentes d'abord, sans doublon de casse", () => {
    expect(knownDestinations(liste)).toEqual(["HM Avicenne", "HMC Amizmiz"]);
  });

  it("l'historique se lit du plus récent au plus ancien ; un nouveau tri sans changement est « confirmé »", () => {
    const v = fiche("TV-1", {
      color: "red",
      history: [
        ev("tagged", 0, { color: "yellow" }),
        ev("retriaged", 5, { color: "red" }),
        ev("retriaged", 9, { color: "red" }),
        ev("moved", 12, { stage: "evacuating", destination: "HM Avicenne" }),
      ],
    });
    expect(historyRows(v).map((r) => [r.e.kind, r.confirmed])).toEqual([
      ["moved", false],
      ["retriaged", true],
      ["retriaged", false],
      ["tagged", false],
    ]);
  });
});
