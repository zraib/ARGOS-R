import { describe, expect, it } from "vitest";
import {
  RELIEF_HOURS,
  engagementsFromCards,
  mergeEngagements,
  engagementsOfHolder,
  incidentsOf,
  namedCoverage,
  occupancyLevel,
  onDuty,
  parkReading,
  releaseTargetOfRow,
  shelterFormProblem,
  shelterReading,
  staffing,
} from "@/lib/entites";
import type { EngagementsBoardView, EngagementView } from "@/lib/registres";
import type { MemberView, VehicleView } from "@/lib/roster";

const at = "2026-12-15T08:00:00.000Z";
const now = Date.parse("2026-12-15T22:00:00.000Z");

const member = (over: Partial<MemberView> = {}): MemberView => ({
  id: "PE-1",
  holderKind: "shelter",
  holderId: "S1",
  matricule: "MLE-1",
  grade: "",
  nom: "N. Amrani",
  category: "social",
  fonction: "Gestionnaire de site",
  spec: "",
  skills: [],
  phone: "",
  status: "available",
  note: "",
  engagement: null,
  createdAt: at,
  updatedAt: at,
  history: [],
  ...over,
});
const vehicle = (over: Partial<VehicleView> = {}): VehicleView => ({
  id: "VH-1",
  holderKind: "unit",
  holderId: "U2",
  plate: "21-0233",
  kind: "truck",
  model: "Camion plateau",
  status: "available",
  note: "",
  engagement: null,
  createdAt: at,
  updatedAt: at,
  history: [],
  ...over,
});
const engagement = (over: Partial<EngagementView> = {}): EngagementView => ({
  id: "AF-1",
  kind: "person",
  incidentId: "INC-1",
  status: "open",
  label: "K. Naciri",
  resourceId: "PE-1",
  detail: "Chef d'agrès",
  holderKind: "unit",
  holderId: "U2",
  holderName: "3e Bataillon du Génie",
  incidentLabel: "INC-1 · Séisme",
  mission: "Déblaiement",
  qty: 1,
  assignedAt: at,
  assignedBy: "opcom",
  assignedByName: "OPCOM",
  releasedAt: null,
  releasedBy: null,
  releasedByName: null,
  back: null,
  returned: null,
  releaseNote: "",
  hours: 14,
  relief: true,
  incidentOpen: true,
  ...over,
});

describe("abri — lecture opérationnelle", () => {
  it("compte l'eau (15 L/pers/j) et les latrines (1 pour 20) d'après les normes Sphère", () => {
    const r = shelterReading({ capacity: 300, occupants: 210, staff: 4 });
    expect(r.waterM3).toBe(3.2); // 210 × 15 L = 3 150 L
    expect(r.toilets).toBe(11); // 210 / 20, arrondi au-dessus
    expect(r.placesLeft).toBe(90);
    expect(r.pct).toBe(70);
    expect(r.occupancy).toBe("ok");
  });

  it("l'encadrement : tenable jusqu'à 1 pour 50, tendu jusqu'à 100, critique au-delà ou sans personne", () => {
    expect(staffing(100, 2)).toMatchObject({ ratio: 50, level: "ok", needed: 2 });
    expect(staffing(160, 2)).toMatchObject({ ratio: 80, level: "tendu" });
    expect(staffing(450, 4)).toMatchObject({ ratio: 113, level: "critique", needed: 9 });
    expect(staffing(30, 0)).toMatchObject({ ratio: null, level: "critique", needed: 1 });
    expect(staffing(0, 0)).toMatchObject({ ratio: null, level: "ok", needed: 0 });
  });

  it("l'encadrement en poste vient de la liste nominative quand elle est complète, sinon de la fiche", () => {
    const liste = [member(), member({ id: "PE-2", status: "deployed" }), member({ id: "PE-3", status: "rest" })];
    expect(onDuty(liste)).toBe(2);
    expect(shelterReading({ capacity: 200, occupants: 120, staff: 3 }, liste)).toMatchObject({ staff: 2, staffSource: "named", listed: 3 });
    // Liste partielle (3 inscrits pour 9 déclarés) : on garde le chiffre de la fiche.
    expect(shelterReading({ capacity: 200, occupants: 120, staff: 9 }, liste)).toMatchObject({ staff: 9, staffSource: "declared", listed: 3 });
    expect(shelterReading({ capacity: 200, occupants: 120, staff: 9 }, [])).toMatchObject({ staff: 9, staffSource: "declared" });
  });

  it("l'occupation suit les seuils de la section (75 % tendu, 92 % critique)", () => {
    expect(occupancyLevel(74)).toBe("ok");
    expect(occupancyLevel(75)).toBe("tendu");
    expect(occupancyLevel(92)).toBe("critique");
    expect(shelterReading({ capacity: 0, occupants: 5, staff: 0 }).occupancy).toBe("critique");
  });

  it("la fiche refuse plus d'hébergés que de places, et un recensement plus grand que les hébergés", () => {
    expect(shelterFormProblem({ capacity: 10, occupants: 11, adults: 0, children: 0, elderly: 0 })).toBe("occupants");
    expect(shelterFormProblem({ capacity: 10, occupants: 5, adults: 4, children: 2, elderly: 0 })).toBe("census");
    expect(shelterFormProblem({ capacity: 10, occupants: 5, adults: 3, children: 2, elderly: 0 })).toBeNull();
  });
});

describe("unité — effectif nommé et parc", () => {
  it("rapporte les noms connus à l'effectif déclaré, borné à 100", () => {
    expect(namedCoverage(12, 400)).toBe(3);
    expect(namedCoverage(500, 400)).toBe(100);
    expect(namedCoverage(3, 0)).toBeNull();
  });

  it("résume un parc : sous le seuil, à réparer, hors service", () => {
    expect(
      parkReading([
        { stock: 2, threshold: 5, cond: "ok" },
        { stock: 9, threshold: 5, cond: "repair" },
        { stock: 1, threshold: 0, cond: "oos" },
      ]),
    ).toEqual({ total: 3, low: 1, repair: 1, oos: 1 });
  });
});

describe("engagements d'une entité", () => {
  it("prend dans le registre ceux de l'entité seulement, les plus anciens d'abord", () => {
    const board = {
      open: [
        engagement({ id: "AF-2", assignedAt: "2026-12-15T10:00:00.000Z", kind: "stock", qty: 40, label: "Tentes" }),
        engagement(),
        engagement({ id: "AF-3", holderId: "U9" }),
      ],
    } as unknown as EngagementsBoardView;
    const rows = engagementsOfHolder(board, "unit", "U2");
    expect(rows.map((r) => r.id)).toEqual(["AF-1", "AF-2"]);
    expect(rows[0]).toMatchObject({ relief: true, closed: false, since: at });
    expect(releaseTargetOfRow(rows[1])).toEqual({ id: "AF-2", kind: "stock", label: "Tentes", detail: "Chef d'agrès", incidentLabel: "INC-1 · Séisme", qty: 40 });
    expect(engagementsOfHolder(null, "unit", "U2")).toEqual([]);
  });

  it("sans le registre, lit les engagements portés par les fiches, avec la relève au seuil du serveur", () => {
    const e = { engagementId: "AF-7", incidentId: "INC-1", incidentLabel: "Séisme", mission: "Recherche", since: at, by: "x", byName: "X" };
    const rows = engagementsFromCards([member({ engagement: e, grade: "Sgt" })], [vehicle({ engagement: { ...e, engagementId: "AF-8", since: "2026-12-15T20:00:00.000Z" } })], now);
    expect(rows.map((r) => [r.id, r.kind, r.hours, r.relief])).toEqual([
      ["AF-7", "person", 14, true],
      ["AF-8", "vehicle", 2, false],
    ]);
    expect(rows[0].label).toBe("Sgt N. Amrani");
    expect(RELIEF_HOURS).toBe(12);
    expect(incidentsOf(rows)).toEqual([{ incidentId: "INC-1", label: "Séisme", n: 2 }]);
  });

  it("ajoute au registre les engagements des fiches qu'il ne voit pas, marqués hors périmètre", () => {
    const e = { engagementId: "AF-1", incidentId: "INC-1", incidentLabel: "Séisme", mission: "Recherche", since: at, by: "x", byName: "X" };
    const cards = engagementsFromCards([member({ engagement: e })], [vehicle({ engagement: { ...e, engagementId: "AF-9" } })], now);
    const board = engagementsOfHolder({ open: [engagement()] } as unknown as EngagementsBoardView, "unit", "U2");
    const rows = mergeEngagements(board, cards);
    expect(rows.map((r) => [r.id, !!r.outside])).toEqual([
      ["AF-1", false],
      ["AF-9", true],
    ]);
  });
});
