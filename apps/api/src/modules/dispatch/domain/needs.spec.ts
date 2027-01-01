// ============================================================================
// IRIS — règles des besoins de la file du répartiteur
// ============================================================================

import {
  NEED_LIMITS,
  NeedNotFoundError,
  NeedStateError,
  NeedValidationError,
  alertNeed,
  assertOpen,
  cancelNeed,
  compareNeeds,
  createNeed,
  emptyDispatchState,
  forwardNeed,
  needNumber,
  overdueNeeds,
  removeIncidentNeeds,
  arriveNeed,
  reopenNeed,
  restoreDispatchState,
  serveByConvoy,
  serveNeed,
  settleNeed,
  type DispatchState,
  type NeedRoute,
  type NewNeedInput,
} from "@/modules/dispatch/domain/needs";
import { answersAt, cellOf, entityEntry, levelAbove } from "@/modules/dispatch/domain/levels";

const ACTOR = { username: "y.tazi", name: "Cne. Y. Tazi" };
/** Le PC tactique demande, le PC FAR sert. */
const ROUTE: NeedRoute = { from: "military", to: "military", level: "far", origin: "pct" };
const UNITE = { username: "s.bennani", name: "Lt. S. Bennani" };
const POINT: [number, number] = [-8.25, 31.22];
const AT = "2026-12-15T08:00:00.000Z";
const LATER = "2026-12-15T09:00:00.000Z";

const input = (over: Partial<NewNeedInput> = {}): NewNeedInput => ({
  kind: "evac",
  urgency: "urgent",
  label: "  Évacuation   de 6 blessés — Amizmiz ",
  incidentId: "INC-2616",
  ...over,
});

const withNeed = (over: Partial<NewNeedInput> = {}, at = AT, id = "REQ-1"): DispatchState => createNeed(emptyDispatchState(), input(over), POINT, ROUTE, ACTOR, at, id);

const serve = (state: DispatchState, id = "REQ-1", missionId = "M-0001") =>
  serveNeed(state, id, { unitId: "U2", unitName: "Groupement U2", missionId, reason: "La plus proche", etaAt: null }, ACTOR, LATER);

describe("Besoins — inscription", () => {
  it("inscrit un besoin ouvert, au point de l'incident, avec sa création dans l'historique", () => {
    const need = withNeed().needs[0];
    expect(need).toMatchObject({
      id: "REQ-1",
      kind: "evac",
      urgency: "urgent",
      label: "Évacuation de 6 blessés — Amizmiz",
      incidentId: "INC-2616",
      target: POINT,
      status: "open",
      served: null,
      cancelNote: "",
      createdAt: AT,
      by: "y.tazi",
      byName: "Cne. Y. Tazi",
      updatedAt: AT,
    });
    expect(need).toMatchObject({ level: "far", to: "military", since: AT, alertedAt: null, origin: "pct" });
    expect(need.history).toEqual([{ kind: "created", at: AT, by: "y.tazi", byName: "Cne. Y. Tazi", level: "far" }]);
  });

  it("garde le point donné, refuse un point illisible", () => {
    expect(withNeed({ target: [-8.1, 31.0] }).needs[0].target).toEqual([-8.1, 31.0]);
    expect(() => withNeed({ target: [-200, 31] })).toThrow(NeedValidationError);
    expect(() => withNeed({ target: [-8, 31, 2] })).toThrow(NeedValidationError);
    expect(() => withNeed({ target: ["a", 31] })).toThrow(NeedValidationError);
  });

  it("refuse une nature, une urgence, un objet ou un incident manquants", () => {
    expect(() => withNeed({ kind: "boat" })).toThrow(NeedValidationError);
    expect(() => withNeed({ urgency: "low" })).toThrow(NeedValidationError);
    expect(() => withNeed({ label: "   " })).toThrow(NeedValidationError);
    expect(() => withNeed({ label: 42 })).toThrow(NeedValidationError);
    expect(() => withNeed({ label: "x".repeat(NEED_LIMITS.labelChars + 1) })).toThrow(NeedValidationError);
    expect(() => withNeed({ incidentId: " " })).toThrow(NeedValidationError);
  });
});

describe("Besoins — servir, annuler, revenir dans la file", () => {
  it("servir nomme l'unité et l'ordre ; un besoin servi ne se sert ni ne s'annule plus", () => {
    const state = serve(withNeed());
    const need = state.needs[0];
    expect(need.status).toBe("served");
    expect(need.served).toEqual({ unitId: "U2", unitName: "Groupement U2", missionId: "M-0001", etaAt: null, arrivedAt: null, at: LATER, by: "y.tazi", byName: "Cne. Y. Tazi" });
    expect(need.updatedAt).toBe(LATER);
    expect(need.history.at(-1)).toEqual({ kind: "served", at: LATER, by: "y.tazi", byName: "Cne. Y. Tazi", unitId: "U2", missionId: "M-0001", note: "La plus proche" });
    expect(() => assertOpen(state, "REQ-1")).toThrow(/déjà servi par Groupement U2/);
    expect(() => serve(state)).toThrow(NeedStateError);
    expect(() => cancelNeed(state, "REQ-1", "Doublon", ACTOR, LATER)).toThrow(/relevez-la d'abord/);
  });

  it("annuler demande un motif ; un besoin annulé est final", () => {
    expect(() => cancelNeed(withNeed(), "REQ-1", "  ", ACTOR, LATER)).toThrow(NeedValidationError);
    expect(() => cancelNeed(withNeed(), "REQ-1", "x".repeat(NEED_LIMITS.noteChars + 1), ACTOR, LATER)).toThrow(NeedValidationError);
    const state = cancelNeed(withNeed(), "REQ-1", " Doublon  de REQ-7 ", ACTOR, LATER);
    expect(state.needs[0]).toMatchObject({ status: "cancelled", cancelNote: "Doublon de REQ-7", updatedAt: LATER });
    expect(state.needs[0].history.at(-1)).toMatchObject({ kind: "cancelled", note: "Doublon de REQ-7" });
    expect(() => cancelNeed(state, "REQ-1", "Encore", ACTOR, LATER)).toThrow(NeedStateError);
    expect(() => assertOpen(state, "REQ-1")).toThrow(/annulé/);
    expect(() => cancelNeed(state, "REQ-9", "x", ACTOR, LATER)).toThrow(NeedNotFoundError);
  });

  it("l'ordre tombé remet le besoin dans la file, avec la cause et le motif de l'unité", () => {
    const served = serve(withNeed());
    const back = reopenNeed(served, { missionId: "M-0001" }, "declined", "  Unité  en  maintenance ", UNITE, "2026-12-15T09:30:00.000Z");
    expect(back.needs[0]).toMatchObject({ status: "open", served: null, updatedAt: "2026-12-15T09:30:00.000Z" });
    expect(back.needs[0].history.at(-1)).toEqual({
      kind: "reopened",
      at: "2026-12-15T09:30:00.000Z",
      by: "s.bennani",
      byName: "Lt. S. Bennani",
      unitId: "U2",
      missionId: "M-0001",
      cause: "declined",
      note: "Unité en maintenance",
    });
    // Un autre ordre, ou un besoin déjà revenu : rien ne change (même objet).
    expect(reopenNeed(served, { missionId: "M-0099" }, "cancelled", "", ACTOR, LATER)).toBe(served);
    expect(reopenNeed(back, { missionId: "M-0001" }, "cancelled", "", ACTOR, LATER)).toBe(back);
    // Revenu, il se sert de nouveau.
    expect(serve(back, "REQ-1", "M-0002").needs[0].served?.missionId).toBe("M-0002");
  });

  it("un convoi sert le besoin jusqu'à son arrivée ; annulé, il le rend à la file", () => {
    const convoy = { id: "TR-7", label: "Eau potable pour Amizmiz" };
    const served = serveByConvoy(withNeed(), "REQ-1", convoy, ACTOR, LATER);
    expect(served.needs[0]).toMatchObject({ status: "served", served: { unitId: "", missionId: "", convoy, etaAt: null, arrivedAt: null, by: "y.tazi" } });
    expect(served.needs[0].history.at(-1)).toMatchObject({ kind: "served", convoy });
    expect(() => assertOpen(served, "REQ-1")).toThrow(/déjà servi par Eau potable pour Amizmiz/);
    expect(() => cancelNeed(served, "REQ-1", "Doublon", ACTOR, LATER)).toThrow(/annulez-le d'abord/);
    // L'identifiant d'un ordre n'est jamais celui d'un convoi.
    expect(reopenNeed(served, { missionId: "" }, "cancelled", "", ACTOR, LATER)).toBe(served);

    const back = reopenNeed(served, { convoyId: "TR-7" }, "cancelled", "Piste coupée", UNITE, LATER);
    expect(back.needs[0]).toMatchObject({ status: "open", served: null });
    expect(back.needs[0].history.at(-1)).toMatchObject({ kind: "reopened", convoy, cause: "cancelled", note: "Piste coupée" });

    const there = arriveNeed(served, { convoyId: "TR-7" }, UNITE, "2026-12-15T10:00:00.000Z");
    expect(there.needs[0]).toMatchObject({ status: "served", served: { arrivedAt: "2026-12-15T10:00:00.000Z" } });
    expect(there.needs[0].history.at(-1)).toMatchObject({ kind: "arrived", by: "s.bennani", convoy });
    // Arrivé, plus rien ne le rouvre ni ne le redit.
    expect(reopenNeed(there, { convoyId: "TR-7" }, "cancelled", "", ACTOR, LATER)).toBe(there);
    expect(arriveNeed(there, { convoyId: "TR-7" }, ACTOR, LATER)).toBe(there);
    expect(() => cancelNeed(there, "REQ-1", "Doublon", ACTOR, LATER)).toThrow(/satisfait/);
    expect(restoreDispatchState(JSON.parse(JSON.stringify(there))).needs).toEqual(there.needs);
  });

  it("une unité sur place satisfait le besoin : relevée après coup, elle ne le rouvre pas", () => {
    const there = arriveNeed(serve(withNeed()), { missionId: "M-0001" }, UNITE, LATER);
    expect(there.needs[0].served).toMatchObject({ unitId: "U2", arrivedAt: LATER });
    expect(reopenNeed(there, { missionId: "M-0001" }, "cancelled", "", ACTOR, LATER)).toBe(there);
  });

  it("l'historique garde la création et les gestes les plus récents", () => {
    let state = withNeed();
    for (let i = 0; i < 40; i++) {
      state = serve(state, "REQ-1", `M-${i}`);
      state = reopenNeed(state, { missionId: `M-${i}` }, "cancelled", "", ACTOR, LATER);
    }
    const history = state.needs[0].history;
    expect(history).toHaveLength(NEED_LIMITS.history);
    expect(history[0].kind).toBe("created");
    expect(history.at(-1)).toMatchObject({ kind: "reopened", missionId: "M-39" });
  });
});

describe("Besoins — transmettre, régler, alerter (ADR 0045)", () => {
  it("transmettre change de niveau et fait repartir le délai ; régler dit comment, et sort le besoin de la file", () => {
    const up = forwardNeed(withNeed(), "REQ-1", { level: "coia", side: "military" }, " Plus d'hélicoptère ", ACTOR, LATER);
    expect(up.needs[0]).toMatchObject({ status: "open", level: "coia", since: LATER, alertedAt: null });
    expect(up.needs[0].history.at(-1)).toMatchObject({ kind: "forwarded", level: "coia", note: "Plus d'hélicoptère" });
    expect(() => settleNeed(up, "REQ-1", " ", "coia", ACTOR, LATER)).toThrow(NeedValidationError);
    const done = settleNeed(up, "REQ-1", "Deux ambulances prises sur place", "coia", ACTOR, LATER);
    expect(done.needs[0]).toMatchObject({ status: "settled", settleNote: "Deux ambulances prises sur place" });
    expect(() => assertOpen(done, "REQ-1")).toThrow(/déjà réglé/);
    expect(() => cancelNeed(done, "REQ-1", "x", ACTOR, LATER)).toThrow(/déjà réglé/);
    expect(restoreDispatchState(JSON.parse(JSON.stringify(done))).needs).toEqual(done.needs);
  });

  it("une urgence haute alerte après 15 minutes, le reste après 60, une seule fois par niveau", () => {
    const urgent = withNeed();
    expect(overdueNeeds(urgent, "2026-12-15T08:14:59.000Z")).toEqual([]);
    expect(overdueNeeds(urgent, "2026-12-15T08:15:00.000Z")).toHaveLength(1);
    expect(overdueNeeds(withNeed({ urgency: "high" }), "2026-12-15T08:59:00.000Z")).toEqual([]);
    expect(overdueNeeds(withNeed({ urgency: "medium" }), "2026-12-15T09:00:00.000Z")).toHaveLength(1);
    const told = alertNeed(urgent, "REQ-1", "coia", ACTOR, LATER);
    expect(told.needs[0]).toMatchObject({ level: "far", alertedAt: LATER });
    expect(overdueNeeds(told, "2026-12-16T08:00:00.000Z")).toEqual([]);
    // Transmise, elle a de nouveau son délai entier.
    const up = forwardNeed(told, "REQ-1", { level: "coia", side: "military" }, undefined, ACTOR, LATER);
    expect(overdueNeeds(up, "2026-12-15T09:14:00.000Z")).toEqual([]);
    expect(overdueNeeds(up, "2026-12-15T09:15:00.000Z")).toHaveLength(1);
  });

  it("un besoin d'avant les niveaux attend au PC qui servait son côté", () => {
    const old = JSON.parse(JSON.stringify(withNeed())).needs[0];
    for (const k of ["level", "since", "alertedAt", "settleNote", "origin"]) delete old[k];
    expect(restoreDispatchState({ needs: [old], seq: 1 }).needs[0]).toMatchObject({ level: "far", since: AT, alertedAt: null });
    expect(restoreDispatchState({ needs: [{ ...old, to: "civil" }], seq: 1 }).needs[0]).toMatchObject({ level: "pco" });
  });
});

describe("Besoins — le chemin d'une demande", () => {
  const all = { tactical: true, far: true };
  it("militaire : PC tactique, PC FAR, COIA ; un poste absent est sauté", () => {
    expect(entityEntry("military", false, all)).toBe("pct");
    expect(entityEntry("military", false, { tactical: false, far: true })).toBe("far");
    expect(entityEntry("military", false, { tactical: false, far: false })).toBe("coia");
    expect(levelAbove("pct", "military", all)).toBe("far");
    expect(levelAbove("far", "military", all)).toBe("coia");
    expect(levelAbove("coia", "military", all)).toBeNull();
  });
  it("civile : PC opérationnel, puis demande de concours", () => {
    expect(entityEntry("civil", false, all)).toBe("pco");
    expect(levelAbove("pco", "civil", all)).toBe("far");
    expect(levelAbove("pco", "civil", { tactical: false, far: false })).toBe("coia");
  });
  it("un hôpital de campagne passe par son hôpital de rattachement, puis par le PC de son côté", () => {
    expect(entityEntry("military", true, all)).toBe("hospital");
    expect(levelAbove("hospital", "military", all)).toBe("pct");
    expect(levelAbove("hospital", "civil", all)).toBe("pco");
  });
  it("un niveau au-dessus peut répondre, jamais un niveau en dessous ni l'autre côté", () => {
    expect(answersAt("far", "pct", "military")).toBe(true);
    expect(answersAt("coia", "pct", "military")).toBe(true);
    expect(answersAt("pct", "far", "military")).toBe(false);
    expect(answersAt("pco", "far", "civil")).toBe(false);
    expect(answersAt("coia", "pco", "civil")).toBe(false);
    expect(answersAt("pct", "hospital", "military")).toBe(true);
    expect(answersAt("pco", "hospital", "military")).toBe(false);
  });
  it("la nature désigne la cellule", () => {
    expect([cellOf("evac"), cellOf("medical"), cellOf("unit"), cellOf("logistics"), cellOf("shelter")]).toEqual(["medical", "medical", "operations", "logistics", "logistics"]);
  });
});

describe("Besoins — ordre de la file", () => {
  it("ceux qui attendent d'abord, le plus urgent puis le plus ancien ; ensuite les sortis, le plus récent d'abord", () => {
    let state = emptyDispatchState();
    const add = (id: string, urgency: string, at: string) => {
      state = createNeed(state, input({ urgency }), POINT, ROUTE, ACTOR, at, id);
    };
    add("REQ-1", "medium", "2026-12-15T06:00:00.000Z");
    add("REQ-2", "urgent", "2026-12-15T07:00:00.000Z");
    add("REQ-3", "urgent", "2026-12-15T06:30:00.000Z");
    add("REQ-4", "high", "2026-12-15T05:00:00.000Z");
    add("REQ-5", "urgent", "2026-12-15T05:00:00.000Z");
    add("REQ-6", "urgent", "2026-12-15T05:00:00.000Z");
    state = cancelNeed(state, "REQ-5", "Doublon", ACTOR, "2026-12-15T08:00:00.000Z");
    state = serve(state, "REQ-6");
    expect([...state.needs].sort(compareNeeds).map((n) => n.id)).toEqual(["REQ-3", "REQ-2", "REQ-4", "REQ-1", "REQ-6", "REQ-5"]);
  });
});

describe("Besoins — incident supprimé, numéros, relecture", () => {
  it("retire les besoins d'un incident, et rend l'état tel quel s'il n'en a pas", () => {
    const state = createNeed(withNeed(), input({ incidentId: "INC-2617" }), POINT, ROUTE, ACTOR, AT, "REQ-2");
    const { state: kept, removed } = removeIncidentNeeds(state, "INC-2616");
    expect(removed).toBe(1);
    expect(kept.needs.map((n) => n.id)).toEqual(["REQ-2"]);
    expect(removeIncidentNeeds(kept, "INC-2616").state).toBe(kept);
  });

  it("lit le numéro d'un identifiant", () => {
    expect(needNumber("REQ-5012")).toBe(5012);
    expect(needNumber("M-0001")).toBe(0);
  });

  it("relit un état enregistré, écarte l'illisible, ne réutilise jamais un numéro", () => {
    const saved = JSON.parse(JSON.stringify(serve(createNeed(withNeed(), input(), POINT, ROUTE, ACTOR, AT, "REQ-40"), "REQ-40")));
    saved.seq = 3;
    saved.needs.push({ id: "REQ-41", kind: "boat" }, { ...saved.needs[0], id: "REQ-42", target: "ici" }, saved.needs[0]);
    saved.needs[0].seeded = true;
    const state = restoreDispatchState(saved);
    expect(state.needs.map((n) => n.id)).toEqual(["REQ-1", "REQ-40"]);
    expect(state.needs[0].seeded).toBe(true);
    expect(state.needs[1]).toMatchObject({ status: "served", served: { unitId: "U2", missionId: "M-0001" } });
    expect(state.seq).toBe(40);
    expect(restoreDispatchState(null)).toEqual(emptyDispatchState());
  });

  it("un besoin « servi » sans engagement lisible revient dans la file", () => {
    const saved = JSON.parse(JSON.stringify(serve(withNeed())));
    saved.needs[0].served = { unitId: "U2" };
    expect(restoreDispatchState(saved).needs[0]).toMatchObject({ status: "open", served: null });
  });
});
