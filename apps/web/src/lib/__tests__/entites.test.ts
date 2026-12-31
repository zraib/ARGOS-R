import { describe, expect, it } from "vitest";
import {
  OCCUPANCY_FULL,
  RELIEF_HOURS,
  SHELTER_RULES,
  byOccupancy,
  engagementsFromCards,
  mergeEngagements,
  engagementsOfHolder,
  incidentsOf,
  namedCoverage,
  networkReading,
  occupancyLevel,
  onDuty,
  parkReading,
  releaseTargetOfRow,
  shelterCensus,
  shelterFamily,
  shelterFormProblem,
  shelterNeeds,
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
  assignedBy: "pco_operations",
  assignedByName: "Cellule opérations",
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

describe("abris — besoins du jour, recensement, réseau", () => {
  const abri = (over: Partial<Parameters<typeof networkReading>[0][number]> = {}) => ({
    id: "AB-1",
    nom: "Abri",
    ville: "Asni",
    capacity: 100,
    occupants: 50,
    staff: 2,
    supplies: "ok" as const,
    needs: "",
    children: 0,
    adults: 0,
    elderly: 0,
    ...over,
  });

  it("besoins d'un abri : eau, trois repas, latrines et encadrants manquants au repère 1 pour 50", () => {
    expect(shelterNeeds(742, 10)).toEqual({ waterM3: 11.1, meals: 2226, toilets: 38, staffNeeded: 15, staffShort: 5 });
    expect(shelterNeeds(742, 24).staffShort).toBe(0);
    expect(shelterNeeds(0, 0)).toEqual({ waterM3: 0, meals: 0, toilets: 0, staffNeeded: 0, staffShort: 0 });
    expect(SHELTER_RULES.mealsPerPersonDay * 100).toBe(shelterNeeds(100, 2).meals);
  });

  it("recensement : un abri non recensé n'a pas « zéro enfant », et un recensement trop grand est borné aux hébergés", () => {
    expect(shelterCensus({ occupants: 40, children: 0, adults: 0, elderly: 0 })).toEqual({ children: 0, adults: 0, elderly: 0, unknown: 40, counted: false });
    expect(shelterCensus({ occupants: 40, children: 10, adults: 20, elderly: 0 })).toEqual({ children: 10, adults: 20, elderly: 0, unknown: 10, counted: true });
    expect(shelterCensus({ occupants: 30, children: 20, adults: 20, elderly: 5 })).toEqual({ children: 20, adults: 10, elderly: 0, unknown: 0, counted: true });
  });

  it("famille : le type d'abri absent reste « non renseigné », pas « en dur »", () => {
    expect(shelterFamily({ kind: "tentes" })).toBe("tentes");
    expect(shelterFamily({ kind: "dur" })).toBe("dur");
    expect(shelterFamily({})).toBe("unknown");
  });

  it("réseau : totaux, saturation, part des enfants, ruptures nommées, besoins sommés abri par abri", () => {
    const r = networkReading([
      abri({ id: "A", nom: "A", capacity: 100, occupants: 95, staff: 1, supplies: "critical", needs: "Vivres", children: 40, adults: 50, elderly: 5 }),
      abri({ id: "B", nom: "B", ville: "asni ", capacity: 200, occupants: 160, staff: 4, supplies: "low", needs: "—", children: 20, adults: 60, elderly: 20 }),
      abri({ id: "C", nom: "C", ville: "Ouirgane", capacity: 100, occupants: 10, staff: 0 }),
    ]);
    expect(r).toMatchObject({ shelters: 3, communes: 2, capacity: 400, occupants: 265, placesLeft: 135, pct: 66, staff: 5 });
    expect(r.bySaturation).toEqual({ ok: 1, tendu: 1, critique: 1 });
    expect(r.census).toEqual({ children: 60, adults: 110, elderly: 25, counted: 195 });
    expect(r.childrenPct).toBe(31);
    // A : 1 pour 95 (tendu) ; B : 1 pour 40 ; C : personne en poste pour 10 hébergés (critique).
    expect(r.understaffed).toBe(1);
    expect(r.staffing).toMatchObject({ ratio: 53, level: "tendu" });
    // Latrines : 5 + 8 + 1, chaque site arrondi pour lui-même ; encadrants manquants : 1 (A) + 0 (B) + 1 (C).
    expect(r.needs).toEqual({ waterM3: 4, meals: 795, toilets: 14, staffNeeded: 2 + 4 + 1, staffShort: 2 });
    expect(r.rupture).toEqual([{ id: "A", nom: "A", needs: "Vivres", needItems: [] }]);
    expect(r.low).toEqual([{ id: "B", nom: "B", needs: "", needItems: [] }]);
    expect(networkReading([]).pct).toBeNull();
    expect(networkReading([]).childrenPct).toBeNull();
  });

  it("tri : du plus plein au plus libre, la rupture d'abord à égalité", () => {
    const list = [
      abri({ id: "x", nom: "X", occupants: 50 }),
      abri({ id: "y", nom: "Y", occupants: OCCUPANCY_FULL }),
      abri({ id: "z", nom: "Z", occupants: 50, supplies: "critical" }),
    ];
    expect(byOccupancy(list).map((s) => s.id)).toEqual(["y", "z", "x"]);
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
