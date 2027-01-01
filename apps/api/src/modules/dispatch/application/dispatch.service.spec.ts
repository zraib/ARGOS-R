// ============================================================================
// IRIS — cas d'usage de la file du répartiteur, avec des ports en mémoire
// ============================================================================

import { DispatchService, type DispatchReader, type EntityReader } from "@/modules/dispatch/application/dispatch.service";
import { NeedNotFoundError, NeedStateError, NeedValidationError, emptyDispatchState, type DispatchState } from "@/modules/dispatch/domain/needs";
import type { ConvoyState, DispatchOrders, DispatchStore, NeedIncident, OrderRequest } from "@/modules/dispatch/ports/dispatch.ports";

const POSTS = { tactical: true, far: true };
const INCIDENTS: Record<string, NeedIncident> = {
  "INC-1": { type: "earthquake", point: [-8.25, 31.22], posts: POSTS, open: true },
  "INC-2": { type: "flood", point: [-7.79, 31.32], posts: { tactical: false, far: false }, open: true },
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
    issue: async (request) => {
      if (refuse) throw refuse;
      if (engaged.has(request.unitId)) throw new NeedStateError(`${request.unitId} est déjà affectée.`);
      if (release === null && hold) await new Promise<void>((r) => (release = r));
      issued.push(request);
      engaged.add(request.unitId);
      return `M-${String(issued.length).padStart(4, "0")}`;
    },
  };
  let hold = false;
  let now = "2026-12-15T08:00:00.000Z";
  let changes = 0;
  const shares: string[] = [];
  const notes: string[] = [];
  /** Les convois inscrits : partis ou non, et qui les a dits arrivés. */
  const convoys = new Map<string, ConvoyState>();
  const received: string[] = [];
  const service: DispatchService = new DispatchService(
    store,
    { nameOf: (u) => (u === "y.tazi" ? "Cne. Y. Tazi" : "") },
    { find: (id) => INCIDENTS[id] },
    { nameOf: (id) => UNITS[id], sideOf: (id) => (UNITS[id] ? (id === "U1" ? "civil" : "military") : undefined), share: (incidentId, unitId, by) => shares.push(`${incidentId} ${unitId} ${by}`) },
    orders,
    {
      find: (id) => convoys.get(id),
      received: (id, by) => {
        received.push(`${id} ${by}`);
        service.arrived({ convoyId: id }, by);
      },
    },
    { changed: () => (changes += 1) },
    {
      requested: (n) => notes.push(`${n.id} → ${n.level}`),
      answered: (n, a, to) => notes.push(`${n.id} ${a.outcome} (${to.join(", ")}) : ${a.outcome === "served" ? a.unitName : a.outcome === "forwarded" ? a.level : "by" in a ? a.by : a.note}`),
      overdue: (n, above) => notes.push(`${n.id} sans réponse → ${above}`),
    },
    { now: () => new Date(now), every: () => () => undefined },
  );
  return {
    service,
    issued,
    shares,
    notes,
    engaged,
    convoys,
    received,
    saved: () => saved,
    changes: () => changes,
    refuse: (e: Error | null) => (refuse = e),
    at: (iso: string) => (now = iso),
    hold: () => {
      hold = true;
      return () => release?.();
    },
  };
}

const reader = (over: Partial<DispatchReader> = {}): DispatchReader => ({
  username: "y.tazi",
  side: "military",
  level: "coia",
  mayNotAssign: () => null,
  seesUnit: () => true,
  issuer: { role: "pct_operations", userId: "y.tazi" },
  rights: { canCreate: true, canEdit: true, canEngage: true },
  sees: () => true,
  sendConvoy: (_need, input) => ({ id: "TR-1", label: String(input.label) }),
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
        reaches: expect.any(Function),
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
    await expect(t.service.serve("REQ-1", { unitId: "U1", reason: "x" }, reader())).rejects.toThrow(/déjà affectée/);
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
    expect(t.service.dropped({ missionId: "M-0099" }, "declined", "", "s.bennani")).toBe(false);
    const before = t.changes();
    expect(t.service.dropped({ missionId: "M-0001" }, "declined", "En maintenance", "s.bennani")).toBe(true);
    expect(t.changes()).toBe(before + 1);
    const need = t.service.view(reader()).needs[0];
    expect(need).toMatchObject({ status: "open", served: null });
    expect(need.history.at(-1)).toMatchObject({ kind: "reopened", cause: "declined", by: "s.bennani", byName: "s.bennani", note: "En maintenance" });
    // Une annulation en cascade, sans compte : « Système ».
    await t.service.serve("REQ-1", { unitId: "U1", reason: "x" }, reader());
    t.service.dropped({ missionId: "M-0002" }, "cancelled", "Incident supprimé", "système");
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

describe("File du répartiteur — le chemin d'une demande (ADR 0045)", () => {
  const poste = (username: string, level: DispatchReader["level"], over: Partial<DispatchReader> = {}) => reader({ username, level, ...over });
  const pct = poste("pct", "pct");
  const far = poste("far", "far");
  const coia = poste("coia", "coia");
  const pco = poste("pco", "pco", { side: "civil" });
  const entity = (over: Partial<EntityReader> = {}): EntityReader => ({ ...reader({ username: "s.bennani", level: null }), entity: { kind: "unit", id: "U2", name: "Groupement U2" }, ...over });
  const one = (t: ReturnType<typeof setup>, who: DispatchReader, id = "REQ-1") => t.service.view(who).needs.find((n) => n.id === id)!;

  it("militaire : l'unité demande au PC tactique, qui transmet au PC FAR, puis au COIA", () => {
    const t = setup();
    t.service.ask(NEED, entity());
    expect(one(t, pct)).toMatchObject({ level: "pct", cell: "medical", canAnswer: true, forwardTo: "far", alertAt: "2026-12-15T08:15:00.000Z" });
    t.service.forward("REQ-1", undefined, pct);
    expect(one(t, pct)).toMatchObject({ level: "far", canAnswer: false, forwardTo: null });
    expect(() => t.service.settle("REQ-1", "Fait", pct)).toThrow(/attend au PC FAR/);
    t.service.forward("REQ-1", "Plus d'ambulance", far);
    expect(one(t, coia)).toMatchObject({ level: "coia", canAnswer: true, forwardTo: null });
    expect(() => t.service.forward("REQ-1", undefined, coia)).toThrow(NeedStateError);
    t.service.settle("REQ-1", "Hélicoptère demandé à la 1re base aérienne", coia);
    expect(one(t, coia)).toMatchObject({ status: "settled", canAnswer: false, alertAt: null });
    // L'auteur suit chaque pas ; ceux qui ont transmis apprennent la réponse.
    expect(t.notes).toEqual([
      "REQ-1 → pct",
      "REQ-1 → far", "REQ-1 forwarded (s.bennani) : far",
      "REQ-1 → coia", "REQ-1 forwarded (s.bennani, pct) : coia",
      "REQ-1 settled (s.bennani, pct, far) : Hélicoptère demandé à la 1re base aérienne",
    ]);
  });

  it("civile : le PC opérationnel en fait une demande de concours ; il ne répond plus à sa place ensuite", () => {
    const t = setup();
    t.service.ask(NEED, entity({ side: "civil", entity: { kind: "shelter", id: "AB-01", name: "Abri" } }));
    expect(one(t, far)).toMatchObject({ level: "pco", to: "civil", canAnswer: false });
    t.service.forward("REQ-1", undefined, pco);
    expect(one(t, far)).toMatchObject({ level: "far", from: "civil", to: "military", canAnswer: true });
    expect(one(t, pco)).toMatchObject({ canAnswer: false });
    // Sans PC FAR, la demande de concours va droit au COIA.
    t.service.ask({ ...NEED, incidentId: "INC-2" }, entity({ side: "civil", entity: { kind: "shelter", id: "AB-01", name: "Abri" } }));
    t.service.forward("REQ-2", undefined, pco);
    expect(one(t, coia, "REQ-2").level).toBe("coia");
  });

  it("un hôpital de campagne passe par son hôpital de rattachement, qui règle ou transmet", () => {
    const t = setup();
    const hmc = entity({ username: "n.zerouali", entity: { kind: "field_hospital", id: "FH-1", name: "HMC" }, attached: { id: "H4", name: "HM Avicenne", side: "military" } });
    const h4 = entity({ username: "director", level: "hospital", entity: { kind: "hospital", id: "H4", name: "HM Avicenne" } });
    const h1 = entity({ username: "other", level: "hospital", entity: { kind: "hospital", id: "H1", name: "CHU" } });
    expect(t.service.ask(NEED, hmc)).toMatchObject({ hospital: { id: "H4" }, requests: [{ level: "hospital" }], received: [] });
    expect(t.service.requests(h4).received[0]).toMatchObject({ id: "REQ-1", canAnswer: true, forwardTo: "pct" });
    expect(t.service.requests(h1).received).toEqual([]);
    expect(() => t.service.answerReceived("REQ-1", "settle", "x", h1)).toThrow(NeedNotFoundError);
    expect(t.service.answerReceived("REQ-1", "forward", undefined, h4).received[0]).toMatchObject({ level: "pct", canAnswer: false });
    t.service.ask(NEED, hmc);
    expect(t.service.answerReceived("REQ-2", "settle", "Six lits ouverts en chirurgie", h4).received.find((n) => n.id === "REQ-2")).toMatchObject({ status: "settled" });
  });

  it("sans réponse, IRIS alerte le niveau au-dessus une fois ; la demande reste où elle est", () => {
    const t = setup();
    t.service.ask(NEED, entity());
    t.at("2026-12-15T08:14:00.000Z");
    expect(t.service.alertOverdue()).toBe(0);
    t.at("2026-12-15T08:16:00.000Z");
    expect(t.service.alertOverdue()).toBe(1);
    expect(t.service.alertOverdue()).toBe(0);
    expect(t.notes.at(-1)).toBe("REQ-1 sans réponse → far");
    expect(one(t, far)).toMatchObject({ level: "pct", alertedAt: "2026-12-15T08:16:00.000Z", alertAt: null, canAnswer: true, forwardTo: "coia" });
  });

  it("une demande au COIA sans réponse remonte à l'État-major général ; celle d'une opération close n'alerte personne", () => {
    const t = setup();
    t.service.ask({ ...NEED, incidentId: "INC-2" }, entity());
    t.at("2026-12-15T09:00:00.000Z");
    INCIDENTS["INC-2"].open = false;
    expect(t.service.alertOverdue()).toBe(0);
    INCIDENTS["INC-2"].open = true;
    expect(t.service.alertOverdue()).toBe(1);
    expect(t.notes.at(-1)).toBe("REQ-1 sans réponse → null");
  });

  it("on retire la sienne ou celle de son PC ; affecter une unité suit le même niveau", async () => {
    const t = setup();
    t.service.create(NEED, pct);
    expect(one(t, poste("autre", "pct"))).toMatchObject({ canWithdraw: true, canAnswer: false, canServe: false });
    await expect(t.service.serve("REQ-1", { unitId: "U2", reason: "x" }, pct)).rejects.toThrow(/attend au PC FAR/);
    expect(() => t.service.cancel("REQ-1", "Doublon", pco)).toThrow(NeedNotFoundError);
    // La Place d'Armes affecte sans répondre à la file.
    expect(one(t, poste("zone", "far", { rights: { canCreate: false, canEdit: false, canEngage: true } }))).toMatchObject({ canServe: true, canAnswer: false });
    t.service.cancel("REQ-1", "Doublon", poste("autre", "pct"));
    expect(t.notes.at(-1)).toBe("REQ-1 refused (pct) : Doublon");
  });
});

describe("File du répartiteur — répondre par un convoi (ADR 0094)", () => {
  const abri: EntityReader = { ...reader({ username: "r.tahiri", side: "civil", level: null }), entity: { kind: "shelter", id: "AB-01", name: "Abri" } };
  const pco = reader({ username: "pco", level: "pco", side: "civil" });
  const far = reader({ username: "far", level: "far" });
  const asked = () => {
    const t = setup();
    t.service.ask({ ...NEED, kind: "logistics", label: "Eau potable" }, abri);
    return t;
  };

  it("le convoi sert la demande ; celui qui l'attend le voit partir, sait quand il arrive, et le reçoit", () => {
    const t = asked();
    t.convoys.set("TR-1", { id: "TR-1", label: "Citerne 1", departed: false, etaAt: null });
    expect(t.service.sendConvoy("REQ-1", { label: "Citerne 1" }, pco).needs[0]).toMatchObject({ status: "served", served: { convoy: { id: "TR-1", label: "Citerne 1" }, step: "waiting" }, canReceive: false });
    expect(t.notes.at(-1)).toBe("REQ-1 convoy (r.tahiri) : Citerne 1");
    t.convoys.set("TR-1", { id: "TR-1", label: "Citerne 1", departed: true, etaAt: "2026-12-15T09:00:00.000Z" });
    const before = t.changes();
    t.service.moved("TR-1");
    t.service.moved("TR-99");
    expect(t.changes()).toBe(before + 1);
    expect(t.service.requests(abri).requests[0]).toMatchObject({ canReceive: true, served: { step: "moving", etaAt: "2026-12-15T09:00:00.000Z" } });
    expect(t.service.received("REQ-1", abri).requests[0]).toMatchObject({ canReceive: false, served: { step: "arrived", arrivedAt: "2026-12-15T08:00:00.000Z" } });
    expect(t.received).toEqual(["TR-1 r.tahiri"]);
    // Celui qui l'a envoyé l'apprend.
    expect(t.notes.at(-1)).toBe("REQ-1 arrived (pco) : Citerne 1");
    expect(() => t.service.received("REQ-1", abri)).toThrow(/déjà arrivé/);
  });

  it("annulé en chemin, la demande attend de nouveau et l'auteur l'apprend", () => {
    const t = asked();
    t.service.sendConvoy("REQ-1", { label: "Citerne 1" }, pco);
    expect(t.service.dropped({ convoyId: "TR-1" }, "cancelled", "Piste coupée", "pco")).toBe(true);
    expect(t.service.requests(abri).requests[0]).toMatchObject({ status: "open", served: null });
    expect(t.notes.at(-1)).toBe("REQ-1 reopened (r.tahiri) : Citerne 1");
  });

  it("seul le niveau où elle attend y répond, une fois ; un refus des transports laisse la demande en place", () => {
    const t = asked();
    expect(() => t.service.sendConvoy("REQ-1", { label: "x" }, far)).toThrow(/attend au PC opérationnel/);
    const refuses = reader({ username: "pco", level: "pco", side: "civil", sendConvoy: () => { throw new NeedStateError("Tentes : 40 demandés, 12 en stock."); } });
    expect(() => t.service.sendConvoy("REQ-1", { label: "x" }, refuses)).toThrow(/12 en stock/);
    expect(t.service.requests(abri).requests[0].status).toBe("open");
    t.service.sendConvoy("REQ-1", { label: "Citerne 1" }, pco);
    expect(() => t.service.sendConvoy("REQ-1", { label: "Citerne 2" }, pco)).toThrow(/déjà servi/);
    expect(() => t.service.received("REQ-9", abri)).toThrow(NeedNotFoundError);
  });
});
