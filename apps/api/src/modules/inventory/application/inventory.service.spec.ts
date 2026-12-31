// ============================================================================
// IRIS — journal des mouvements de stock : cas d'usage (doublures en mémoire)
// ============================================================================

import { InventoryService, type InventoryReader } from "@/modules/inventory/application/inventory.service";
import {
  MovementNotFoundError,
  MovementScopeError,
  MovementStateError,
  type InventoryState,
} from "@/modules/inventory/domain/movements";
import type { InventoryParks, InventoryStore, ParkItem } from "@/modules/inventory/ports/inventory.ports";

class MemoryStore implements InventoryStore {
  saved: InventoryState | null = null;
  constructor(private readonly initial: InventoryState = { movements: [], seq: 0 }) {}
  load(): InventoryState {
    return this.initial;
  }
  save(state: InventoryState): void {
    this.saved = state;
  }
}

class MemoryParks implements InventoryParks {
  readonly items = new Map<string, ParkItem>([
    ["EQ-1", { id: "EQ-1", desig: "Motopompe thermique", cat: "Hydraulique", unitId: "U2", stock: 9, cond: "ok" }],
    ["EQ-2", { id: "EQ-2", desig: "Radio tactique", cat: "Transmissions", unitId: "U1", stock: 5, cond: "ok" }],
  ]);
  private next = 10;
  readonly units: Record<string, string> = { U1: "1er Groupement d'Intervention", U2: "3e Bataillon du Génie" };

  item(itemId: string): ParkItem | undefined {
    const i = this.items.get(itemId);
    return i ? { ...i } : undefined;
  }
  unitName(unitId: string): string | undefined {
    return this.units[unitId];
  }
  list() {
    return Object.entries(this.units).map(([unitId, name]) => ({ unitId, name }));
  }
  shift(itemId: string, delta: number): number {
    const i = this.items.get(itemId)!;
    i.stock += delta;
    return i.stock;
  }
  receive(unitId: string, model: Pick<ParkItem, "desig" | "cat" | "cond">, qty: number): { itemId: string; stock: number } {
    const same = [...this.items.values()].find((i) => i.unitId === unitId && i.desig.toLowerCase() === model.desig.toLowerCase());
    if (same) {
      same.stock += qty;
      return { itemId: same.id, stock: same.stock };
    }
    const id = `EQ-${this.next++}`;
    this.items.set(id, { id, ...model, unitId, stock: qty });
    return { itemId: id, stock: qty };
  }
}

const NOW = new Date("2026-12-15T10:00:00.000Z");

function setup(initial?: InventoryState) {
  const store = new MemoryStore(initial);
  const parks = new MemoryParks();
  const events = { count: 0, changed() { this.count += 1; } };
  const service = new InventoryService(
    store,
    { nameOf: (u) => (u === "resp.parc" ? "Cne. A. Kabbaj" : "") },
    parks,
    { labelOf: (id) => (id === "INC-2616" ? "INC-2616 · Séisme d'Al Haouz" : id === "INC-2617" ? "INC-2617 · Crues de l'Ourika" : undefined) },
    events,
    { now: () => NOW },
  );
  return { service, store, parks, events };
}

const admin: InventoryReader = { username: "m.zraib", canRecord: true, restricted: false, park: null, sees: () => true, seesPark: () => true, tends: () => true };
const parc: InventoryReader = { username: "resp.parc", canRecord: true, restricted: true, park: "U2", sees: (id) => id === "INC-2616", seesPark: () => true, tends: () => true };

describe("InventoryService", () => {
  it("une sortie fait baisser le stock et s'inscrit avec son auteur, son heure et ses lieux", () => {
    const { service, parks, store, events } = setup();
    const view = service.record({ type: "out", itemId: "EQ-1", qty: 3, place: "Zone Al Haouz", incidentId: "INC-2616" }, parc);
    expect(parks.items.get("EQ-1")!.stock).toBe(6);
    expect(view.movements[0]).toMatchObject({
      id: "MV-1",
      type: "out",
      qty: 3,
      delta: -3,
      stockAfter: 6,
      from: "3e Bataillon du Génie",
      to: "Zone Al Haouz",
      incidentId: "INC-2616",
      by: "resp.parc",
      byName: "Cne. A. Kabbaj",
      at: NOW.toISOString(),
    });
    expect(store.saved?.seq).toBe(1);
    expect(events.count).toBe(1);
  });

  it("une sortie sans destination prend le libellé de l'incident", () => {
    const { service } = setup();
    const view = service.record({ type: "out", itemId: "EQ-1", qty: 1, incidentId: "INC-2616" }, parc);
    expect(view.movements[0].to).toBe("INC-2616 · Séisme d'Al Haouz");
  });

  it("une entrée vient de sa source vers le parc", () => {
    const { service, parks } = setup();
    const view = service.record({ type: "in", itemId: "EQ-1", qty: 4, place: "Base logistique EMG" }, parc);
    expect(parks.items.get("EQ-1")!.stock).toBe(13);
    expect(view.movements[0]).toMatchObject({ from: "Base logistique EMG", to: "3e Bataillon du Génie", delta: 4, incidentId: null });
  });

  it("un transfert retire au parc qui envoie et crée l'article dans celui qui reçoit, puis le complète", () => {
    const { service, parks } = setup();
    let view = service.record({ type: "transfer", itemId: "EQ-1", qty: 2, toUnitId: "U1" }, parc);
    const created = view.movements[0].toItemId!;
    expect(parks.items.get("EQ-1")!.stock).toBe(7);
    expect(parks.items.get(created)).toMatchObject({ unitId: "U1", desig: "Motopompe thermique", stock: 2 });
    expect(view.movements[0]).toMatchObject({ toUnitId: "U1", toUnitName: "1er Groupement d'Intervention", to: "1er Groupement d'Intervention" });
    view = service.record({ type: "transfer", itemId: "EQ-1", qty: 1, toUnitId: "U1" }, parc);
    expect(view.movements[0].toItemId).toBe(created);
    expect(parks.items.get(created)!.stock).toBe(3);
  });

  it("une correction ramène au stock compté et garde sa raison", () => {
    const { service, parks } = setup();
    const view = service.record({ type: "adjust", itemId: "EQ-1", counted: 7, note: "Deux pompes réformées" }, parc);
    expect(parks.items.get("EQ-1")!.stock).toBe(7);
    expect(view.movements[0]).toMatchObject({ type: "adjust", cause: "count", delta: -2, qty: 2, note: "Deux pompes réformées" });
  });

  it("refuse avant de toucher au stock : article, parc ou incident inconnu, incident hors de portée, stock insuffisant", () => {
    const { service, parks, store } = setup();
    expect(() => service.record({ type: "out", itemId: "EQ-9", qty: 1, place: "x" }, admin)).toThrow(MovementNotFoundError);
    expect(() => service.record({ type: "transfer", itemId: "EQ-1", qty: 1, toUnitId: "U9" }, admin)).toThrow(/Parc U9 inconnu/);
    expect(() => service.record({ type: "out", itemId: "EQ-1", qty: 1, incidentId: "INC-9" }, admin)).toThrow(MovementNotFoundError);
    expect(() => service.record({ type: "out", itemId: "EQ-1", qty: 1, incidentId: "INC-2617" }, parc)).toThrow(MovementNotFoundError);
    expect(() => service.record({ type: "out", itemId: "EQ-1", qty: 10, place: "x" }, admin)).toThrow(MovementStateError);
    expect(parks.items.get("EQ-1")!.stock).toBe(9);
    expect(store.saved).toBeNull();
  });

  it("un Responsable Équipement n'inscrit que pour son parc ; sans parc, rien", () => {
    const { service } = setup();
    expect(() => service.record({ type: "in", itemId: "EQ-2", qty: 1, place: "x" }, parc)).toThrow(MovementScopeError);
    const orphan: InventoryReader = { ...parc, park: null };
    expect(() => service.record({ type: "in", itemId: "EQ-1", qty: 1, place: "x" }, orphan)).toThrow(/Aucun parc/);
    expect(service.view(orphan)).toMatchObject({ canRecord: false, park: null });
    expect(service.view(parc)).toMatchObject({ canRecord: true, park: "U2" });
    expect(service.view(admin)).toMatchObject({ canRecord: true, park: null });
    // Les parcs sont nommés et triés, pour tous les comptes.
    expect(service.view(parc).parks).toEqual([
      { unitId: "U1", name: "1er Groupement d'Intervention", held: false },
      { unitId: "U2", name: "3e Bataillon du Génie", held: true },
    ]);
    expect(service.view({ ...admin, canRecord: false }).canRecord).toBe(false);
    // L'administration inscrit pour tout parc.
    expect(service.record({ type: "in", itemId: "EQ-2", qty: 1, place: "x" }, admin).movements[0].unitId).toBe("U1");
  });

  it("inscrit ce que la gestion des parcs change : ajout avec stock, correction, retrait ; rien sans quantité", () => {
    const { service } = setup();
    const item = { id: "EQ-3", desig: "Compresseur", cat: "Génie", unitId: "U2", stock: 4, cond: "ok" as const };
    expect(service.parkChanged({ kind: "created", item, by: "resp.parc" })).toBe(true);
    expect(service.parkChanged({ kind: "stock", item: { ...item, stock: 2 }, before: 4, by: "resp.parc" })).toBe(true);
    expect(service.parkChanged({ kind: "removed", item: { ...item, stock: 2 }, by: "système" })).toBe(true);
    expect(service.parkChanged({ kind: "created", item: { ...item, stock: 0 }, by: "resp.parc" })).toBe(false);
    expect(service.parkChanged({ kind: "removed", item: { ...item, stock: 0 }, by: "resp.parc" })).toBe(false);
    const [removed, corrected, created] = service.view(admin).movements;
    expect(created).toMatchObject({ type: "adjust", cause: "created", delta: 4, stockAfter: 4, byName: "Cne. A. Kabbaj" });
    expect(corrected).toMatchObject({ cause: "count", delta: -2, stockAfter: 2 });
    expect(removed).toMatchObject({ cause: "removed", delta: -2, stockAfter: 0, by: "système", byName: "Système" });
  });

  it("sert les plus récents d'abord, sans le marqueur de démonstration, et dit combien le journal en garde", () => {
    const { service } = setup({
      seq: 4,
      movements: [
        { id: "MV-4", type: "in", cause: null, itemId: "EQ-1", item: "Motopompe", cat: "", unitId: "U2", unitName: "", qty: 1, delta: 1, stockAfter: 1, toUnitId: null, toUnitName: null, toItemId: null, from: "", to: "", incidentId: null, note: "", at: "2026-12-14T08:00:00.000Z", by: "demo", byName: "Démo", seeded: true },
      ],
    });
    service.record({ type: "in", itemId: "EQ-1", qty: 1, place: "Base" }, admin);
    const view = service.view(admin);
    expect(view.movements.map((m) => m.id)).toEqual(["MV-5", "MV-4"]);
    expect(view.total).toBe(2);
    expect("seeded" in view.movements[1]).toBe(false);
    expect(service.documentsPark("U2")).toBe(true);
    expect(service.documentsPark("U1")).toBe(false);
  });
});
