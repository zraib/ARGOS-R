// ============================================================================
// IRIS — cas d'usage du registre des plans, avec des adaptateurs en mémoire
// ============================================================================

import { PlansService } from "@/modules/plans/application/plans.service";
import { PlanNotFoundError, PlanStateError, emptyPlansState, type PlansState } from "@/modules/plans/domain/plans";
import { demoPlansState, withoutDemo } from "@/modules/plans/infrastructure/demo-plans";
import type { PlansStore } from "@/modules/plans/ports/plans.ports";

class MemoryStore implements PlansStore {
  saved: PlansState[] = [];
  constructor(private initial: PlansState = emptyPlansState()) {}
  load(): PlansState {
    return this.initial;
  }
  save(state: PlansState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as PlansState);
  }
}

const rights = { canCreate: true, canEdit: true, canEnforce: true, canCommand: true, canDelete: false };
const contenu = { name: "Plan Inondation — Ourika", type: "Risque", zone: "Marrakech-Safi", version: "v1.0" };

function setup(initial?: PlansState) {
  const store = new MemoryStore(initial);
  let events = 0;
  const journal: [boolean, string, string][] = [];
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new PlansService(
    store,
    { nameOf: (u) => (u === "m.pco_operations" ? "Col. M. El Fassi" : "") },
    { changed: () => void events++ },
    { note: (active, label, username) => void journal.push([active, label, username]) },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, journal, events: () => events };
}

describe("PlansService", () => {
  it("inscrit des plans au nom du compte et à l'heure du serveur, références sur trois chiffres", () => {
    const { service, store, events } = setup();
    service.create(contenu, "m.pco_operations", rights);
    const v = service.create({ ...contenu, name: "Plan Canicule", status: "active" }, "m.inconnu", rights);
    expect(v.plans.map((p) => [p.id, p.name, p.status, p.history[0].byName, p.updatedAt])).toEqual([
      ["PL-002", "Plan Canicule", "active", "m.inconnu", "2026-12-15T10:02:00.000Z"],
      ["PL-001", "Plan Inondation — Ourika", "draft", "Col. M. El Fassi", "2026-12-15T10:01:00.000Z"],
    ]);
    expect(v).toMatchObject(rights);
    expect(store.saved.at(-1)?.seq).toBe(2);
    expect(events()).toBe(2);
  });

  it("range les déclenchés d'abord, puis en vigueur, en révision, brouillons, expirés", () => {
    const { service } = setup();
    for (const [name, status] of [["D", "draft"], ["C", "review"], ["B", "active"], ["A", "active"]] as const) {
      service.create({ ...contenu, name, status }, "m.pco_operations", rights);
    }
    service.setStatus("PL-001", "review", "m.pco_operations", rights);
    service.setStatus("PL-001", "active", "m.pco_operations", rights);
    service.setStatus("PL-001", "expired", "m.pco_operations", rights);
    const v = service.setTriggered("PL-003", true, "m.pco_operations", rights);
    expect(v.plans.map((p) => p.name)).toEqual(["B", "A", "C", "D"]);
  });

  it("un déclenchement et une levée passent dans la main courante, une seule fois chacun", () => {
    const { service, journal } = setup();
    service.create({ ...contenu, status: "active" }, "m.pco_operations", rights);
    service.setTriggered("PL-001", true, "m.pco_operations", rights);
    expect(() => service.setTriggered("PL-001", true, "m.pco_operations", rights)).toThrow(PlanStateError);
    service.setTriggered("PL-001", false, "m.pco_operations", rights);
    expect(journal).toEqual([
      [true, "PL-001 · Plan Inondation — Ourika", "m.pco_operations"],
      [false, "PL-001 · Plan Inondation — Ourika", "m.pco_operations"],
    ]);
  });

  it("une modification sans changement n'enregistre ni ne diffuse rien", () => {
    const { service, store, events } = setup();
    service.create(contenu, "m.pco_operations", rights);
    service.edit("PL-001", contenu, "m.pco_operations", rights);
    expect(store.saved).toHaveLength(1);
    expect(events()).toBe(1);
    const v = service.edit("PL-001", { ...contenu, version: "v1.1" }, "m.pco_operations", rights);
    expect(v.plans[0].version).toBe("v1.1");
    expect(store.saved).toHaveLength(2);
    expect(() => service.edit("PL-404", contenu, "m.pco_operations", rights)).toThrow(PlanNotFoundError);
  });

  it("retirer un plan ne libère pas sa référence", () => {
    const { service } = setup();
    service.create(contenu, "m.pco_operations", rights);
    expect(service.remove("PL-001", rights).plans).toEqual([]);
    expect(service.create(contenu, "m.pco_operations", rights).plans[0].id).toBe("PL-002");
  });

  it("la démonstration est marquée, cohérente, reprend la numérotation après elle, et sort d'un bloc", () => {
    const demo = demoPlansState(new Date("2026-12-15T10:00:00Z"));
    expect(demo.items.length).toBeGreaterThan(5);
    expect(demo.items.every((p) => p.seeded === true)).toBe(true);
    // Seul un plan en vigueur est déclenché ; chaque plan a sa création en tête.
    expect(demo.items.filter((p) => p.triggered).every((p) => p.status === "active")).toBe(true);
    expect(demo.items.every((p) => p.history[0].kind === "created" && p.updatedAt === p.history.at(-1)?.at)).toBe(true);
    const { service } = setup(demo);
    const v = service.create(contenu, "m.pco_operations", rights);
    expect(v.plans.some((p) => p.id === "PL-031")).toBe(true);
    expect(v.plans[0].triggered).not.toBeNull();
    expect(v.plans.some((p) => "seeded" in p)).toBe(false);
    const ajouté = v.plans.find((p) => p.id === "PL-031")!;
    const { state, removed } = withoutDemo({ ...demo, items: [...demo.items, { ...ajouté }] });
    expect(removed).toBe(demo.items.length);
    expect(state.items.map((p) => p.id)).toEqual(["PL-031"]);
  });
});
