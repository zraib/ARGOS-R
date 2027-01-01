// ============================================================================
// IRIS — cas d'usage du registre des plans, avec des adaptateurs en mémoire
// ============================================================================

import { PlanForbiddenError, PlansService, type PlansReader } from "@/modules/plans/application/plans.service";
import { PlanNotFoundError, PlanStateError, PlanValidationError, emptyPlansState, type NewPlanInput, type PlansState } from "@/modules/plans/domain/plans";
import { demoPlansState, refreshDemo, withoutDemo } from "@/modules/plans/infrastructure/demo-plans";
import type { PlanCall, PlanOperation, PlansStore } from "@/modules/plans/ports/plans.ports";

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

const reader = (over: Partial<PlansReader> = {}): PlansReader => ({
  canCreate: true, canEdit: true, canEnforce: true, canCommand: true, canDelete: false, canRecord: false,
  username: "m.pco_operations", role: "coia", sees: (id) => id !== "INC-9", ...over,
});
const moi = reader();
const contenu: NewPlanInput = {
  name: "Plan Inondation — Ourika",
  hazards: ["flood"],
  national: false,
  regions: ["Marrakech-Safi"],
  version: "v1.0",
  actions: [
    { text: "Prévenir les douars", owner: "pco_operations", delay: 0 },
    { text: "Fermer la route", owner: "pct_securite", delay: 30 },
    { text: "Ouvrir les abris", owner: "pco_operations", delay: 90 },
  ],
};
const OPERATIONS: Record<string, PlanOperation> = {
  "INC-1": { id: "INC-1", title: "Crue de l'Ourika", region: "Marrakech-Safi" },
  "INC-2": { id: "INC-2", title: "Crue du Sebou", region: "Fès-Meknès" },
  "INC-9": { id: "INC-9", title: "Ailleurs", region: "Marrakech-Safi" },
};

function setup(initial?: PlansState) {
  const store = new MemoryStore(initial);
  let events = 0;
  const calls: PlanCall[] = [];
  const journal: [string, string, string][] = [];
  const feed: [string, string][] = [];
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new PlansService(
    store,
    { nameOf: (u) => (u === "m.pco_operations" ? "Col. M. El Fassi" : "") },
    { changed: () => void events++, called: (c) => void calls.push(c) },
    { note: (kind, label, username) => void journal.push([kind, label, username]) },
    { open: (id) => OPERATIONS[id], titleOf: (id) => OPERATIONS[id]?.title, note: (id, line) => void feed.push([id, line]) },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, journal, feed, calls, events: () => events };
}

describe("PlansService", () => {
  it("inscrit des plans au nom du compte et à l'heure du serveur, références sur trois chiffres", () => {
    const { service, store, events } = setup();
    service.create(contenu, moi);
    const v = service.create({ ...contenu, name: "Plan Canicule", status: "active" }, reader({ username: "m.inconnu" }));
    expect(v.plans.map((p) => [p.id, p.name, p.status, p.history[0].byName, p.updatedAt])).toEqual([
      ["PL-002", "Plan Canicule", "active", "m.inconnu", "2026-12-15T10:02:00.000Z"],
      ["PL-001", "Plan Inondation — Ourika", "draft", "Col. M. El Fassi", "2026-12-15T10:01:00.000Z"],
    ]);
    expect(v).toMatchObject({ canCreate: true, canEdit: true, canEnforce: true, canCommand: true, canDelete: false });
    // Ce que le lecteur est ne se recopie pas dans la réponse.
    expect(Object.keys(v).sort()).toEqual(["canCommand", "canCreate", "canDelete", "canEdit", "canEnforce", "plans"]);
    expect(store.saved.at(-1)?.seq).toBe(2);
    expect(events()).toBe(2);
  });

  it("range les déclenchés d'abord, puis en vigueur, en révision, brouillons, expirés", () => {
    const { service } = setup();
    for (const [name, status] of [["D", "draft"], ["C", "review"], ["B", "active"], ["A", "active"]] as const) {
      service.create({ ...contenu, name, status }, moi);
    }
    service.setStatus("PL-001", "review", moi);
    service.setStatus("PL-001", "active", moi);
    service.setStatus("PL-001", "expired", moi);
    const v = service.trigger("PL-003", undefined, moi);
    expect(v.plans.map((p) => p.name)).toEqual(["B", "A", "C", "D"]);
  });

  it("déclencher pour une opération prévient chaque fonction de ses actions, et l'inscrit à la main courante et au fil", () => {
    const { service, journal, feed, calls } = setup();
    service.create({ ...contenu, status: "active" }, moi);
    const v = service.trigger("PL-001", "INC-1", moi);
    expect(v.plans[0].triggered).toMatchObject({ incidentId: "INC-1", incidentTitle: "Crue de l'Ourika" });
    expect(v.plans[0].actions.map((a) => a.dueAt)).toEqual(["2026-12-15T10:02:00.000Z", "2026-12-15T10:32:00.000Z", "2026-12-15T11:32:00.000Z"]);
    expect(() => service.trigger("PL-001", undefined, moi)).toThrow(PlanStateError);
    service.setDone("PL-001", "A-1", true, reader({ role: "pco_operations" }));
    service.setDone("PL-001", "A-1", false, reader({ role: "pco_operations" }));
    service.setDone("PL-001", "A-2", true, reader({ role: "pct_securite" }));
    service.standDown("PL-001", moi);
    const nom = "PL-001 · Plan Inondation — Ourika";
    expect(journal.map(([kind, label]) => [kind, label])).toEqual([
      ["plan_activation", nom],
      ["plan_action", `${nom} : Prévenir les douars`],
      ["plan_action_undone", `${nom} : Prévenir les douars`],
      ["plan_action", `${nom} : Fermer la route`],
      ["plan_stand_down", nom],
    ]);
    expect(feed).toEqual([["INC-1", `${nom} : plan déclenché`], ["INC-1", `${nom} : plan levé`]]);
    expect(calls.map((c) => [c.step, c.tasks])).toEqual([
      ["triggered", [{ owner: "pco_operations", count: 2 }, { owner: "pct_securite", count: 1 }]],
      // À la levée, seuls ceux qui avaient encore à faire l'apprennent.
      ["stood_down", [{ owner: "pco_operations", count: 2 }]],
    ]);
  });

  it("l'opération finie, ses plans sont levés ; ceux d'une autre, ou déclenchés à titre préventif, restent", () => {
    const { service, journal, feed, calls } = setup();
    for (const name of ["A", "B", "C"]) service.create({ ...contenu, name, status: "active" }, moi);
    service.trigger("PL-001", "INC-1", moi);
    service.trigger("PL-002", undefined, moi);
    service.setDone("PL-001", "A-2", true, reader({ role: "pct_securite" }));
    expect(service.serving("INC-1")).toEqual([{ id: "PL-001", name: "A", left: 2 }]);
    expect([service.documents("INC-1"), service.documents("INC-2")]).toEqual([true, false]);
    expect(service.endFor("INC-1", "Système")).toBe(1);
    expect(service.endFor("INC-1", "Système")).toBe(0);
    expect(service.view(moi).plans.map((p) => [p.id, p.triggered !== null])).toEqual([["PL-002", true], ["PL-001", false], ["PL-003", false]]);
    expect(journal.at(-1)).toEqual(["plan_stand_down", "PL-001 · A", "Système"]);
    expect(feed.at(-1)).toEqual(["INC-1", "PL-001 · A : plan levé"]);
    expect(calls.at(-1)).toMatchObject({ step: "stood_down", incidentId: "INC-1", tasks: [{ owner: "pco_operations", count: 2 }] });
    // L'incident supprimé, son fil n'existe plus : on n'y écrit pas.
    service.trigger("PL-003", "INC-1", moi);
    service.endFor("INC-1", "Système", true);
    expect(feed.at(-1)).toEqual(["INC-1", "PL-003 · C : plan déclenché"]);
    expect(calls.at(-1)).not.toHaveProperty("incidentId");
  });

  it("refuse une opération fermée, qu'on ne voit pas, ou d'une région que le plan ne couvre pas", () => {
    const { service, journal } = setup();
    service.create({ ...contenu, status: "active" }, moi);
    expect(() => service.trigger("PL-001", "INC-404", moi)).toThrow(PlanValidationError);
    expect(() => service.trigger("PL-001", "INC-9", moi)).toThrow(PlanValidationError);
    expect(() => service.trigger("PL-001", "INC-2", moi)).toThrow(PlanStateError);
    expect(journal).toEqual([]);
  });

  it("une action revient à sa fonction dans sa région, ou à qui tient la main courante", () => {
    const { service } = setup();
    service.create({ ...contenu, status: "active" }, moi);
    service.trigger("PL-001", "INC-1", moi);
    const may = (over: Partial<PlansReader>) => service.view(reader(over)).plans[0].actions.map((a) => a.mayDo);
    expect(may({ role: "pco_operations", region: "Marrakech-Safi" })).toEqual([true, false, true]);
    expect(may({ role: "pco_operations", region: "Souss-Massa" })).toEqual([false, false, false]);
    expect(may({ role: "pct_securite", sees: () => false })).toEqual([false, false, false]);
    expect(may({ role: "pct_chef", canRecord: true })).toEqual([true, true, true]);
    expect(() => service.setDone("PL-001", "A-1", true, reader({ role: "pct_securite" }))).toThrow(PlanForbiddenError);
  });

  it("un compte de région décide dans la sienne, pas ailleurs ni pour tout le pays", () => {
    const { service } = setup();
    service.create({ ...contenu, status: "active" }, moi);
    service.create({ ...contenu, name: "Zélé national", national: true, regions: [], status: "active" }, moi);
    const wali = (region: string) => reader({ role: "wali", region });
    expect(service.view(wali("Marrakech-Safi")).plans.map((p) => p.within)).toEqual([true, false]);
    expect(() => service.trigger("PL-001", undefined, wali("Souss-Massa"))).toThrow(PlanForbiddenError);
    expect(() => service.trigger("PL-002", undefined, wali("Marrakech-Safi"))).toThrow(PlanForbiddenError);
    expect(() => service.setStatus("PL-001", "expired", wali("Souss-Massa"))).toThrow(PlanForbiddenError);
    expect(service.trigger("PL-001", undefined, wali("Marrakech-Safi")).plans[0].triggered).not.toBeNull();
  });

  it("une opération qu'un compte ne voit pas se tait, dans le déclenchement comme dans l'historique", () => {
    const { service } = setup();
    service.create({ ...contenu, status: "active" }, moi);
    service.trigger("PL-001", "INC-1", moi);
    const [p] = service.view(reader({ sees: () => false })).plans;
    expect(p.triggered).toMatchObject({ incidentElsewhere: true });
    expect(JSON.stringify(p)).not.toContain("INC-1");
    expect(JSON.stringify(p)).not.toContain("Crue de l'Ourika");
  });

  it("la veille lit ce que chaque plan couvre ; un territoire à préciser ne couvre rien", () => {
    const { service } = setup({ seq: 2, items: [{ ...demoPlansState(new Date()).items[1], national: false, regions: [] }] });
    service.create({ ...contenu, status: "active" }, moi);
    expect(service.facts().map((f) => [f.hazards, f.regions, f.active])).toEqual([[[], [], true], [["flood"], ["Marrakech-Safi"], true]]);
  });

  it("une modification sans changement n'enregistre ni ne diffuse rien", () => {
    const { service, store, events } = setup();
    service.create(contenu, moi);
    service.edit("PL-001", contenu, moi);
    expect(store.saved).toHaveLength(1);
    expect(events()).toBe(1);
    const v = service.edit("PL-001", { ...contenu, version: "v1.1" }, moi);
    expect(v.plans[0].version).toBe("v1.1");
    expect(store.saved).toHaveLength(2);
    expect(() => service.edit("PL-404", contenu, moi)).toThrow(PlanNotFoundError);
  });

  it("retirer un plan ne libère pas sa référence", () => {
    const { service } = setup();
    service.create(contenu, moi);
    expect(service.remove("PL-001", moi).plans).toEqual([]);
    expect(service.create(contenu, moi).plans[0].id).toBe("PL-002");
  });

  it("la démonstration est marquée, cohérente, reprend la numérotation après elle, et sort d'un bloc", () => {
    const demo = demoPlansState(new Date("2026-12-15T10:00:00Z"));
    expect(demo.items.length).toBeGreaterThan(5);
    expect(demo.items.every((p) => p.seeded === true)).toBe(true);
    // Seul un plan en vigueur est déclenché ; chaque plan a sa création en tête.
    expect(demo.items.filter((p) => p.triggered).every((p) => p.status === "active")).toBe(true);
    expect(demo.items.filter((p) => p.status === "active").every((p) => p.actions.length > 0 && (p.national || p.regions.length > 0))).toBe(true);
    expect(demo.items.every((p) => p.history[0].kind === "created" && p.updatedAt === p.history.at(-1)?.at)).toBe(true);
    const { service } = setup(demo);
    const v = service.create(contenu, moi);
    expect(v.plans.some((p) => p.id === "PL-031")).toBe(true);
    expect(v.plans[0].triggered).not.toBeNull();
    expect(v.plans.some((p) => "seeded" in p)).toBe(false);
    const ajouté = v.plans.find((p) => p.id === "PL-031")!;
    const { state, removed } = withoutDemo({ ...demo, items: [...demo.items, { ...ajouté, triggered: null }] });
    expect(removed).toBe(demo.items.length);
    expect(state.items.map((p) => p.id)).toEqual(["PL-031"]);
  });

  it("les plans de démonstration d'une station déjà ouverte reçoivent leur contenu ; celui d'un opérateur reste le sien", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const old = { id: "PL-009", name: "Plan Inondation", type: "Risque", zone: "Marrakech-Safi", version: "v3.0", status: "active", updatedAt: "2026-12-01T00:00:00Z", history: [] };
    const { items } = refreshDemo({ items: [{ ...old, seeded: true }, { ...old, id: "PL-031" }] }, now) as { items: { actions?: unknown[] }[] };
    expect(items[0].actions?.length).toBeGreaterThan(2);
    expect(items[1]).not.toHaveProperty("actions");
    expect(refreshDemo(null, now)).toBeNull();
  });
});
