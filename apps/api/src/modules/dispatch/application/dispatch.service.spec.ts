// ============================================================================
// IRIS — cas d'usage de la file du répartiteur, avec des ports en mémoire
// ============================================================================

import { DispatchService, type DispatchReader } from "@/modules/dispatch/application/dispatch.service";
import { NeedNotFoundError, NeedStateError, NeedValidationError, emptyDispatchState, type DispatchState } from "@/modules/dispatch/domain/needs";
import type { DispatchOrders, DispatchStore, OrderRequest } from "@/modules/dispatch/ports/dispatch.ports";

const INCIDENTS: Record<string, { type: string; point: [number, number] }> = {
  "INC-1": { type: "earthquake", point: [-8.25, 31.22] },
  "INC-2": { type: "flood", point: [-7.79, 31.32] },
};
const UNITS: Record<string, string> = { U1: "Groupement U1", U2: "Groupement U2" };

function setup(initial: DispatchState = emptyDispatchState()) {
  let saved = initial;
  const store: DispatchStore = { load: () => saved, save: (s) => (saved = s) };
  const issued: OrderRequest[] = [];
  const engaged = new Set<string>();
  let refuse: Error | null = null;
  let release: (() => void) | null = null;
  const orders: DispatchOrders = {
    engaged: async (unitId) => engaged.has(unitId),
    issue: async (request) => {
      if (refuse) throw refuse;
      if (release === null && hold) await new Promise<void>((r) => (release = r));
      issued.push(request);
      engaged.add(request.unitId);
      return `M-${String(issued.length).padStart(4, "0")}`;
    },
  };
  let hold = false;
  let changes = 0;
  const shares: string[] = [];
  const notes: string[] = [];
  const service = new DispatchService(
    store,
    { nameOf: (u) => (u === "y.tazi" ? "Cne. Y. Tazi" : "") },
    { find: (id) => INCIDENTS[id] },
    { nameOf: (id) => UNITS[id], sideOf: (id) => (UNITS[id] ? (id === "U1" ? "civil" : "military") : undefined), share: (incidentId, unitId, by) => shares.push(`${incidentId} ${unitId} ${by}`) },
    orders,
    { changed: () => (changes += 1) },
    { requested: (n) => notes.push(`${n.id} → ${n.to}`), answered: (n, a) => notes.push(`${n.id} ${a.outcome} : ${a.outcome === "served" ? a.unitName : a.note}`) },
    { now: () => new Date("2026-12-15T08:00:00.000Z") },
  );
  return {
    service,
    issued,
    shares,
    notes,
    engaged,
    saved: () => saved,
    changes: () => changes,
    refuse: (e: Error | null) => (refuse = e),
    hold: () => {
      hold = true;
      return () => release?.();
    },
  };
}

const reader = (over: Partial<DispatchReader> = {}): DispatchReader => ({
  username: "y.tazi",
  side: "military",
  engages: ["military", "civil"],
  seesUnit: () => true,
  issuer: { role: "pct_operations", userId: "y.tazi" },
  rights: { canCreate: true, canEdit: true, canEngage: true },
  sees: () => true,
  ...over,
});

const NEED = { kind: "evac", urgency: "urgent", label: "Évacuation de 6 blessés", incidentId: "INC-1" };

describe("File du répartiteur — lecture et inscription", () => {
  it("inscrit un besoin au point de l'incident, avec l'auteur de la session, et prévient les postes", () => {
    const t = setup();
    const view = t.service.create(NEED, reader());
    expect(view).toMatchObject({ canCreate: true, canEdit: true, canEngage: true });
    expect(view.needs[0]).toMatchObject({ id: "REQ-1", target: [-8.25, 31.22], byName: "Cne. Y. Tazi", incidentType: "earthquake", status: "open" });
    expect(t.saved().seq).toBe(1);
    expect(t.changes()).toBe(1);
    // Un compte sans nom dans le registre : son matricule.
    expect(t.service.create(NEED, reader({ username: "x.dev" })).needs.find((n) => n.id === "REQ-2")?.byName).toBe("x.dev");
  });

  it("un incident inconnu ou hors de portée est « introuvable », sans rien inscrire", () => {
    const t = setup();
    expect(() => t.service.create({ ...NEED, incidentId: "INC-9" }, reader())).toThrow(NeedNotFoundError);
    expect(() => t.service.create({ ...NEED, incidentId: "INC-2" }, reader({ sees: (id) => id === "INC-1" }))).toThrow(NeedNotFoundError);
    expect(t.saved().needs).toEqual([]);
    expect(t.changes()).toBe(0);
  });

  it("chacun ne lit que les besoins des incidents qu'il voit, sans le marqueur de démonstration", () => {
    const t = setup();
    t.service.create(NEED, reader());
    t.service.create({ ...NEED, incidentId: "INC-2", urgency: "medium" }, reader());
    const state = t.saved();
    state.needs[0].seeded = true;
    const view = t.service.view(reader({ sees: (id) => id === "INC-2" }));
    expect(view.needs.map((n) => n.id)).toEqual(["REQ-2"]);
    expect(view.needs[0].incidentType).toBe("flood");
    expect(t.service.view(reader()).needs.some((n) => "seeded" in n)).toBe(false);
  });
});

describe("File du répartiteur — servir un besoin", () => {
  it("émet un ordre vers l'unité, puis sort le besoin de la file", async () => {
    const t = setup();
    t.service.create(NEED, reader());
    const view = await t.service.serve("REQ-1", { unitId: "U2", reason: " La plus proche ", etaMin: 25 }, reader());
    expect(t.issued).toEqual([
      {
        incidentId: "INC-1",
        unitId: "U2",
        label: "Groupement U2 — REQ-1 · La plus proche",
        note: "Besoin REQ-1 : Évacuation de 6 blessés",
        etaMin: 25,
        from: { role: "pct_operations", userId: "y.tazi" },
      },
    ]);
    expect(view.needs[0]).toMatchObject({ status: "served", served: { unitId: "U2", unitName: "Groupement U2", missionId: "M-0001" } });
  });

  it("vérifie tout AVANT d'émettre : besoin ouvert, motif, délai, unité connue et libre", async () => {
    const t = setup();
    t.service.create(NEED, reader());
    t.service.create(NEED, reader());
    t.service.cancel("REQ-2", "Doublon", reader());
    await expect(t.service.serve("REQ-2", { unitId: "U1", reason: "x" }, reader())).rejects.toThrow(NeedStateError);
    await expect(t.service.serve("REQ-1", { unitId: "U1", reason: " " }, reader())).rejects.toThrow(NeedValidationError);
    await expect(t.service.serve("REQ-1", { unitId: "U1", reason: "x", etaMin: 2.5 }, reader())).rejects.toThrow(NeedValidationError);
    await expect(t.service.serve("REQ-1", { unitId: "U1", reason: "x", etaMin: -1 }, reader())).rejects.toThrow(NeedValidationError);
    await expect(t.service.serve("REQ-1", { unitId: "", reason: "x" }, reader())).rejects.toThrow(NeedValidationError);
    await expect(t.service.serve("REQ-1", { unitId: "U9", reason: "x" }, reader())).rejects.toThrow(NeedNotFoundError);
    t.engaged.add("U1");
    await expect(t.service.serve("REQ-1", { unitId: "U1", reason: "x" }, reader())).rejects.toThrow(/déjà engagée/);
    await expect(t.service.serve("REQ-1", { unitId: "U2", reason: "x" }, reader({ sees: () => false }))).rejects.toThrow(NeedNotFoundError);
    expect(t.issued).toEqual([]);
    expect(t.saved().needs[0].status).toBe("open");
  });

  it("un ordre refusé par la boucle laisse le besoin dans la file", async () => {
    const t = setup();
    t.service.create(NEED, reader());
    t.refuse(new NeedValidationError("Objet trop long"));
    await expect(t.service.serve("REQ-1", { unitId: "U2", reason: "x" }, reader())).rejects.toThrow("Objet trop long");
    expect(t.saved().needs[0].status).toBe("open");
    // Le besoin n'est pas resté « en cours d'engagement ».
    t.refuse(null);
    await expect(t.service.serve("REQ-1", { unitId: "U2", reason: "x" }, reader())).resolves.toBeDefined();
  });

  it("deux engagements simultanés : un seul ordre part", async () => {
    const t = setup();
    t.service.create(NEED, reader());
    const release = t.hold();
    const first = t.service.serve("REQ-1", { unitId: "U1", reason: "x" }, reader());
    await expect(t.service.serve("REQ-1", { unitId: "U2", reason: "y" }, reader())).rejects.toThrow(/en cours d'engagement/);
    await new Promise((r) => setImmediate(r));
    release();
    await first;
    expect(t.issued.map((o) => o.unitId)).toEqual(["U1"]);
  });
});

describe("File du répartiteur — ordre tombé, incident supprimé", () => {
  it("un ordre refusé ou annulé remet son besoin dans la file", async () => {
    const t = setup();
    t.service.create(NEED, reader());
    await t.service.serve("REQ-1", { unitId: "U2", reason: "x" }, reader());
    expect(t.service.orderDropped("M-0099", "declined", "", "s.bennani")).toBe(false);
    const before = t.changes();
    expect(t.service.orderDropped("M-0001", "declined", "En maintenance", "s.bennani")).toBe(true);
    expect(t.changes()).toBe(before + 1);
    const need = t.service.view(reader()).needs[0];
    expect(need).toMatchObject({ status: "open", served: null });
    expect(need.history.at(-1)).toMatchObject({ kind: "reopened", cause: "declined", by: "s.bennani", byName: "s.bennani", note: "En maintenance" });
    // Une annulation en cascade, sans compte : « Système ».
    await t.service.serve("REQ-1", { unitId: "U1", reason: "x" }, reader());
    t.service.orderDropped("M-0002", "cancelled", "Incident supprimé", "système");
    expect(t.service.view(reader()).needs[0].history.at(-1)).toMatchObject({ cause: "cancelled", by: "système", byName: "Système" });
  });

  it("un incident supprimé emporte ses besoins ; seuls ceux des opérateurs le retiennent", () => {
    const t = setup();
    t.service.create(NEED, reader());
    t.service.create({ ...NEED, incidentId: "INC-2" }, reader());
    t.saved().needs[1].seeded = true;
    expect(t.service.documents("INC-1")).toBe(true);
    expect(t.service.documents("INC-2")).toBe(false);
    expect(t.service.dropIncident("INC-1")).toBe(1);
    expect(t.service.dropIncident("INC-1")).toBe(0);
    expect(t.saved().needs.map((n) => n.id)).toEqual(["REQ-2"]);
  });
});
