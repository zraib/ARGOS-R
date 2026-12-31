import { describe, expect, it } from "vitest";
import {
  NO_FILTER,
  arrivalsOf,
  bedWaitMin,
  bodiesWaiting,
  boardOf,
  countByColor,
  countByStage,
  filterVictims,
  filtering,
  historyRows,
  pathOf,
  patientsOf,
  placesServed,
  pointNameTaken,
  pointSummary,
  retriageColors,
  tagTaken,
  type TriageBoardView,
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
    pointName: "PMA Amizmiz",
    gestures: [],
    ...over,
  };
}

function point(id: string, name: string, open = true, over: Partial<TriagePoint> = {}): TriagePoint {
  return { id, name, open, canKeep: true, createdAt: at(0), by: "m.bennani", byName: "Méd. Cne. H. Bennani", updatedAt: at(0), ...over };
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
    expect(countByStage(liste)).toEqual({ site: 2, evacuating: 1, hospital: 2, released: 1, morgue: 0 });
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
  });
});

describe("triage — ce que servent les points", () => {
  const board: TriageBoardView = {
    points: [
      point("TP-1", "PMA Amizmiz", true, { incidentId: "INC-1", serves: "Séisme" }),
      point("TP-2", "Entrée HMC", true, { fieldHospitalId: "FH-1", serves: "HMC Amizmiz" }),
      point("TP-3", "PMA Asni", false, { incidentId: "INC-1", serves: "Séisme" }),
      point("TP-4", "Ancien point"),
    ],
    victims: [fiche("TV-1"), fiche("TV-2", { pointId: "TP-3" }), fiche("TV-3", { pointId: "TP-2" }), fiche("TV-4", { pointId: "TP-4" })],
    opensFor: [],
    canDelete: false,
  };

  it("les opérations d'abord, avec les fiches de tous leurs points ; un point sans opération n'en fait pas une", () => {
    expect(placesServed(board)).toEqual([
      { kind: "incident", id: "INC-1", nom: "Séisme", count: 2 },
      { kind: "field_hospital", id: "FH-1", nom: "HMC Amizmiz", count: 1 },
    ]);
  });

  it("le tableau se réduit à une opération ou à un hôpital de campagne", () => {
    expect(boardOf(board, null)).toBe(board);
    const un = boardOf(board, { kind: "incident", id: "INC-1" });
    expect([un.points.map((p) => p.id), un.victims.map((v) => v.id)]).toEqual([["TP-1", "TP-3"], ["TV-1", "TV-2"]]);
    expect(boardOf(board, { kind: "field_hospital", id: "FH-1" }).victims.map((v) => v.id)).toEqual(["TV-3"]);
  });
});

describe("triage — le lit et le parcours", () => {
  const bed = (state: "asked" | "reserved", min: number, id = "H2") => ({ kind: "hospital" as const, id, nom: "HMI Marrakech", state, at: at(min), by: "z.lahlou", byName: "Cdt Z. Lahlou" });

  it("une demande sans réponse compte ses minutes ; un lit réservé n'attend plus", () => {
    expect(bedWaitMin(fiche("TV-1", { bed: bed("asked", 5) }), Date.parse(at(17)))).toBe(12);
    expect(bedWaitMin(fiche("TV-1", { bed: bed("reserved", 5) }), Date.parse(at(17)))).toBeNull();
    expect(bedWaitMin(fiche("TV-1"), Date.parse(at(17)))).toBeNull();
  });

  it("un établissement range ce qui vient vers lui, la plus ancienne demande d'abord", () => {
    const h2 = { kind: "hospital" as const, id: "H2", nom: "HMI Marrakech" };
    const a = arrivalsOf(
      [
        fiche("TV-1", { bed: bed("asked", 9) }),
        fiche("TV-2", { bed: bed("asked", 3) }),
        fiche("TV-3", { bed: bed("reserved", 1), stage: "evacuating" }),
        fiche("TV-4", { bed: bed("reserved", 1) }),
        fiche("TV-5", { stage: "hospital", admitted: h2 }),
        fiche("TV-6", { bed: bed("asked", 1, "H9") }),
        // Repartie d'un hôpital de campagne : elle n'y est plus.
        fiche("TV-7", { stage: "evacuating", admitted: h2, bed: bed("reserved", 2, "H9") }),
      ],
      "hospital",
      "H2",
    );
    expect(Object.fromEntries(Object.entries(a).map(([k, l]) => [k, l.map((v: TriageVictim) => v.id)]))).toEqual({
      asked: ["TV-2", "TV-1"], coming: ["TV-3"], expected: ["TV-4"], admitted: ["TV-5"],
    });
  });

  it("un hôpital de campagne voit ses morts sans morgue, à son entrée comme dans ses lits, et les patients dont il peut dire le décès", () => {
    const fh = { kind: "field_hospital" as const, id: "FH-1", nom: "HMC Amizmiz" };
    const dead = { color: "black" as const, gestures: ["entrust" as const] };
    const victims = [
      fiche("TV-1", { ...dead, pointId: "TP-9" }),
      fiche("TV-2", { ...dead, stage: "hospital", admitted: fh }),
      // Morts ailleurs, ou déjà partis.
      fiche("TV-3", dead),
      fiche("TV-4", { color: "black", stage: "morgue", admitted: fh }),
      fiche("TV-5", { stage: "hospital", admitted: fh, gestures: ["entrust"] }),
      fiche("TV-6", { stage: "hospital", admitted: fh }),
    ];
    const points = [point("TP-1", "PMA Amizmiz"), point("TP-9", "Entrée", true, { fieldHospitalId: "FH-1" })];
    expect(bodiesWaiting({ points, victims }, "field_hospital", "FH-1").map((v) => v.id)).toEqual(["TV-1", "TV-2"]);
    expect(bodiesWaiting({ points, victims }, "hospital", "FH-1")).toEqual([]);
    expect(patientsOf(victims, "field_hospital", "FH-1").map((v) => v.id)).toEqual(["TV-5"]);
  });

  it("le parcours dit ce qui est fait, ce qu'on attend, et recommence au lit pour un second départ", () => {
    const etats = (v: TriageVictim) => pathOf(v).map((k) => k.state).join(" ");
    expect(etats(fiche("TV-1"))).toBe("done now todo todo");
    expect(etats(fiche("TV-1", { bed: bed("asked", 5) }))).toBe("done now todo todo");
    expect(etats(fiche("TV-1", { bed: bed("reserved", 5) }))).toBe("done done now todo");
    expect(etats(fiche("TV-1", { stage: "evacuating", bed: bed("reserved", 5) }))).toBe("done done done now");
    expect(etats(fiche("TV-1", { stage: "hospital" }))).toBe("done done done done");
    expect(etats(fiche("TV-1", { stage: "hospital", bed: bed("asked", 5) }))).toBe("done now todo todo");
    expect(pathOf(fiche("TV-1", { color: "black" }))).toEqual([]);
    expect(pathOf(fiche("TV-1", { stage: "released" }))).toEqual([]);
    expect(pathOf(fiche("TV-1", { color: "black", stage: "morgue" }))).toEqual([]);
  });

  it("en route, un décès ne se pose pas : la victime revient d'abord", () => {
    expect(retriageColors({ stage: "site" })).toEqual(["red", "yellow", "green", "black"]);
    expect(retriageColors({ stage: "evacuating" })).toEqual(["red", "yellow", "green"]);
  });
});

describe("triage — historique", () => {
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
