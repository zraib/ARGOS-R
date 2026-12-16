import { describe, expect, it } from "vitest";
import {
  NO_ENGAGEMENTS_FILTER,
  NO_MATERIEL_FILTER,
  applySuggestion,
  engagedIncidents,
  engagementFlag,
  filterIsEmpty,
  filterStockLines,
  filterVehicles,
  hoursOnIncidents,
  meansByIncident,
  meansKpis,
  openMeansEngagements,
  pastEngagements,
  stockEngageable,
  stockShortfall,
  suggestMaterial,
  vehiclesByKind,
} from "@/lib/materiel";
import { VEHICLE_KINDS } from "@/lib/roster";
import type { EngagementView, StockEntry, VehicleCard } from "@/lib/registres";

const at = "2026-12-15T08:00:00.000Z";
const vehicle = (over: Partial<VehicleCard> = {}): VehicleCard => ({
  id: "VH-1",
  holderKind: "unit",
  holderId: "U1",
  holderName: "1er Groupement d'Intervention",
  holderCity: "Rabat",
  plate: "21-0147",
  kind: "ambulance",
  model: "Ambulance de réanimation",
  status: "available",
  note: "",
  createdAt: at,
  updatedAt: at,
  engagement: null,
  ...over,
});
const line = (over: Partial<StockEntry> = {}): StockEntry => ({
  id: "EQ-1",
  desig: "Tente modulaire 12 places",
  cat: "Hébergement",
  cond: "ok",
  unitId: "U4",
  unitName: "2e Groupe Logistique",
  stock: 46,
  threshold: 20,
  engaged: 0,
  ...over,
});
const engagement = (over: Partial<EngagementView> = {}): EngagementView => ({
  id: "AF-1",
  kind: "vehicle",
  incidentId: "INC-1",
  status: "open",
  label: "21-0147",
  resourceId: "VH-1",
  detail: "Ambulance",
  holderKind: "unit",
  holderId: "U1",
  holderName: "1er GI",
  incidentLabel: "INC-1 · Séisme",
  mission: "Évacuations",
  qty: 1,
  assignedAt: at,
  assignedBy: "a",
  assignedByName: "A",
  releasedAt: null,
  releasedBy: null,
  releasedByName: null,
  back: null,
  returned: null,
  releaseNote: "",
  hours: 4,
  relief: false,
  incidentOpen: true,
  ...over,
});

describe("moyens — recherche", () => {
  it("la nature écarte les véhicules ou le matériel", () => {
    const v = [vehicle()];
    const s = [line()];
    expect(filterVehicles(v, { ...NO_MATERIEL_FILTER, scope: "stock" })).toEqual([]);
    expect(filterStockLines(s, { ...NO_MATERIEL_FILTER, scope: "vehicles" })).toEqual([]);
    expect(filterStockLines(s, NO_MATERIEL_FILTER)).toHaveLength(1);
  });

  it("le matériel n'a ni catégorie de véhicule ni autre entité qu'une unité", () => {
    const s = [line()];
    expect(filterStockLines(s, { ...NO_MATERIEL_FILTER, kind: "ambulance" })).toEqual([]);
    expect(filterStockLines(s, { ...NO_MATERIEL_FILTER, holderKind: "hospital" })).toEqual([]);
    expect(filterStockLines(s, { ...NO_MATERIEL_FILTER, holderKind: "unit" })).toHaveLength(1);
  });

  it("la disponibilité du matériel se lit dans son stock, son état et ce qui est sorti", () => {
    const s = [line(), line({ id: "EQ-2", cond: "repair" }), line({ id: "EQ-3", cond: "oos" }), line({ id: "EQ-4", stock: 0 }), line({ id: "EQ-5", engaged: 3 })];
    const ids = (status: typeof NO_MATERIEL_FILTER.status) => filterStockLines(s, { ...NO_MATERIEL_FILTER, status }).map((x) => x.id);
    expect(ids("free")).toEqual(["EQ-1", "EQ-5"]);
    expect(ids("maintenance")).toEqual(["EQ-2"]);
    expect(ids("out_of_service")).toEqual(["EQ-3"]);
    expect(ids("engaged")).toEqual(["EQ-5"]);
  });
  it("seul le matériel en état part sur un incident", () => {
    expect(stockEngageable(line())).toBe(46);
    expect(stockEngageable(line({ cond: "repair" }))).toBe(0);
    expect(stockEngageable(line({ cond: "oos" }))).toBe(0);
    expect(stockEngageable(line({ stock: -2 }))).toBe(0);
  });

  it("une suggestion devient la recherche et resserre la nature", () => {
    expect(applySuggestion(NO_MATERIEL_FILTER, { kind: "plate", value: "21-0147", count: 1 })).toMatchObject({ q: "21-0147", scope: "vehicles" });
    expect(applySuggestion(NO_MATERIEL_FILTER, { kind: "item", value: "Tente", count: 2 })).toMatchObject({ q: "Tente", scope: "stock" });
    expect(applySuggestion({ ...NO_MATERIEL_FILTER, scope: "stock" }, { kind: "holder", value: "CHU", count: 2 }).scope).toBe("stock");
    expect(filterIsEmpty(NO_MATERIEL_FILTER)).toBe(true);
    expect(filterIsEmpty({ ...NO_MATERIEL_FILTER, q: " " })).toBe(true);
    expect(filterIsEmpty({ ...NO_MATERIEL_FILTER, status: "free" })).toBe(false);
  });
});

describe("moyens — chiffres et graphes", () => {
  it("compte les véhicules libres, engagés, immobilisés et les lignes sous le seuil", () => {
    const v = [
      vehicle(),
      vehicle({ id: "VH-2", status: "engaged", engagement: { engagementId: "AF-1", incidentId: "INC-1", incidentLabel: "x", mission: "", since: at, by: "a", byName: "A" } }),
      vehicle({ id: "VH-3", status: "maintenance" }),
      vehicle({ id: "VH-4", status: "out_of_service" }),
    ];
    const k = meansKpis(v, [line(), line({ id: "EQ-2", stock: 2, threshold: 6 })], [engagement({ relief: true }), engagement({ id: "AF-2", kind: "stock", qty: 5, incidentOpen: false })]);
    expect(k).toMatchObject({ vehicles: 4, free: 1, engaged: 1, down: 2, lowLines: 1, stockLines: 2, engagedQty: 5, attention: 2 });
  });

  it("range les véhicules par catégorie, les plus fournies d'abord, sans catégorie vide", () => {
    const rows = vehiclesByKind([vehicle(), vehicle({ id: "VH-2", kind: "truck" }), vehicle({ id: "VH-3", kind: "truck", status: "maintenance" })], VEHICLE_KINDS);
    expect(rows.map((r) => r.kind)).toEqual(["truck", "ambulance"]);
    expect(rows[0].counts).toEqual({ available: 1, engaged: 0, maintenance: 1, out_of_service: 0 });
  });

  it("le matériel sous le seuil, le plus démuni d'abord", () => {
    const rows = stockShortfall([line(), line({ id: "EQ-2", stock: 3, threshold: 5 }), line({ id: "EQ-3", stock: 1, threshold: 6 })]);
    expect(rows.map((r) => r.id)).toEqual(["EQ-3", "EQ-2"]);
    expect(rows[0].missing).toBe(5);
  });

  it("les moyens par incident ignorent les personnes", () => {
    const rows = meansByIncident([engagement(), engagement({ id: "AF-2", kind: "person" }), engagement({ id: "AF-3", kind: "stock", qty: 12 })]);
    expect(rows).toEqual([{ incidentId: "INC-1", label: "INC-1 · Séisme", people: 0, vehicles: 1, stock: 12, total: 2 }]);
  });
});

describe("moyens — engagements", () => {
  it("incident clos avant relève, rien sinon", () => {
    expect(engagementFlag(engagement({ incidentOpen: false, relief: true }))).toBe("closed");
    expect(engagementFlag(engagement({ relief: true }))).toBe("relief");
    expect(engagementFlag(engagement())).toBeNull();
  });

  it("les plus anciens d'abord, filtrés par nature, incident, à traiter et recherche", () => {
    const open = [
      engagement({ id: "AF-2", assignedAt: "2026-12-15T10:00:00.000Z", kind: "stock", label: "Tente", resourceId: "EQ-1" }),
      engagement({ id: "AF-1", relief: true }),
      engagement({ id: "AF-3", kind: "person" }),
      engagement({ id: "AF-4", incidentId: "INC-2", incidentLabel: "INC-2 · Crue", assignedAt: "2026-12-14T08:00:00.000Z" }),
    ];
    expect(openMeansEngagements(open, NO_ENGAGEMENTS_FILTER).map((e) => e.id)).toEqual(["AF-4", "AF-1", "AF-2"]);
    expect(openMeansEngagements(open, { ...NO_ENGAGEMENTS_FILTER, kind: "stock" }).map((e) => e.id)).toEqual(["AF-2"]);
    expect(openMeansEngagements(open, { ...NO_ENGAGEMENTS_FILTER, only: "attention" }).map((e) => e.id)).toEqual(["AF-1"]);
    expect(openMeansEngagements(open, { ...NO_ENGAGEMENTS_FILTER, incidentId: "INC-2" }).map((e) => e.id)).toEqual(["AF-4"]);
    expect(openMeansEngagements(open, { ...NO_ENGAGEMENTS_FILTER, q: "crue" }).map((e) => e.id)).toEqual(["AF-4"]);
    expect(engagedIncidents(open)).toEqual([
      { id: "INC-1", label: "INC-1 · Séisme", n: 2 },
      { id: "INC-2", label: "INC-2 · Crue", n: 1 },
    ]);
  });

  it("les engagements passés d'un véhicule, du plus récent au plus ancien, et ses heures sur incident", () => {
    const list = [
      engagement({ id: "AF-1", status: "released", releasedAt: "2026-12-10T08:00:00.000Z", hours: 10 }),
      engagement({ id: "AF-2", status: "released", releasedAt: "2026-12-12T08:00:00.000Z", hours: 6 }),
      engagement({ id: "AF-3", hours: 4 }),
    ];
    expect(pastEngagements(list).map((e) => e.id)).toEqual(["AF-2", "AF-1"]);
    expect(hoursOnIncidents(list)).toBe(20);
  });
});

describe("moyens — saisie semi-automatique", () => {
  const labels = { ambulance: "Ambulance", truck: "Camion" } as Record<string, string>;
  const label = (k: string) => labels[k] ?? k;

  it("propose d'abord les catégories de véhicule, qui deviennent un filtre", () => {
    const v = [vehicle(), vehicle({ id: "VH-2", kind: "truck", model: "Renault 6x6" })];
    const s = suggestMaterial(v, [], "cam", ["ambulance", "truck"], label);
    expect(s[0]).toMatchObject({ kind: "vkind", vkind: "truck", count: 1 });
    expect(applySuggestion({ ...NO_MATERIEL_FILTER, q: "cam" }, s[0])).toMatchObject({ q: "", kind: "truck", scope: "vehicles" });
  });

  it("la recherche lit aussi le nom de la catégorie", () => {
    const v = [vehicle({ kind: "truck", model: "Renault 6x6" })];
    expect(filterVehicles(v, { ...NO_MATERIEL_FILTER, q: "camion" }, label)).toHaveLength(1);
    expect(filterVehicles(v, { ...NO_MATERIEL_FILTER, q: "camion" })).toHaveLength(0);
  });
});
