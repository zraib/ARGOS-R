// ============================================================================
// IRIS — règles des besoins de la file du répartiteur
// ============================================================================

import {
  NEED_LIMITS,
  NeedNotFoundError,
  NeedStateError,
  NeedValidationError,
  assertOpen,
  cancelNeed,
  compareNeeds,
  createNeed,
  emptyDispatchState,
  needNumber,
  removeIncidentNeeds,
  reopenNeed,
  restoreDispatchState,
  serveNeed,
  type DispatchState,
  type NewNeedInput,
} from "@/modules/dispatch/domain/needs";

const ACTOR = { username: "y.tazi", name: "Cne. Y. Tazi", side: "military" as const };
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

const withNeed = (over: Partial<NewNeedInput> = {}, at = AT, id = "REQ-1"): DispatchState => createNeed(emptyDispatchState(), input(over), POINT, ACTOR, at, id);

const serve = (state: DispatchState, id = "REQ-1", missionId = "M-0001") =>
  serveNeed(state, id, { unitId: "U2", unitName: "Groupement U2", missionId, reason: "La plus proche" }, ACTOR, LATER);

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
    expect(need.history).toEqual([{ kind: "created", at: AT, by: "y.tazi", byName: "Cne. Y. Tazi" }]);
  });

  it("garde le point donné, refuse un point illisible", () => {
    expect(withNeed({ target: [-8.1, 31.0] }).needs[0].target).toEqual([-8.1, 31.0]);
    expect(() => withNeed({ target: [-200, 31] })).toThrow(NeedValidationError);
    expect(() => withNeed({ target: [-8, 31, 2] })).toThrow(NeedValidationError);
    expect(() => withNeed({ target: ["a", 31] })).toThrow(NeedValidationError);
  });

  it("refuse une nature, une urgence, un objet ou un incident manquants", () => {
    expect(() => withNeed({ kind: "medical" })).toThrow(NeedValidationError);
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
    expect(need.served).toEqual({ unitId: "U2", unitName: "Groupement U2", missionId: "M-0001", at: LATER, by: "y.tazi", byName: "Cne. Y. Tazi" });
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
    const back = reopenNeed(served, "M-0001", "declined", "  Unité  en  maintenance ", UNITE, "2026-12-15T09:30:00.000Z");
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
    expect(reopenNeed(served, "M-0099", "cancelled", "", ACTOR, LATER)).toBe(served);
    expect(reopenNeed(back, "M-0001", "cancelled", "", ACTOR, LATER)).toBe(back);
    // Revenu, il se sert de nouveau.
    expect(serve(back, "REQ-1", "M-0002").needs[0].served?.missionId).toBe("M-0002");
  });

  it("l'historique garde la création et les gestes les plus récents", () => {
    let state = withNeed();
    for (let i = 0; i < 40; i++) {
      state = serve(state, "REQ-1", `M-${i}`);
      state = reopenNeed(state, `M-${i}`, "cancelled", "", ACTOR, LATER);
    }
    const history = state.needs[0].history;
    expect(history).toHaveLength(NEED_LIMITS.history);
    expect(history[0].kind).toBe("created");
    expect(history.at(-1)).toMatchObject({ kind: "reopened", missionId: "M-39" });
  });
});

describe("Besoins — ordre de la file", () => {
  it("ceux qui attendent d'abord, le plus urgent puis le plus ancien ; ensuite les sortis, le plus récent d'abord", () => {
    let state = emptyDispatchState();
    const add = (id: string, urgency: string, at: string) => {
      state = createNeed(state, input({ urgency }), POINT, ACTOR, at, id);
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
    const state = createNeed(withNeed(), input({ incidentId: "INC-2617" }), POINT, ACTOR, AT, "REQ-2");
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
    const saved = JSON.parse(JSON.stringify(serve(createNeed(withNeed(), input(), POINT, ACTOR, AT, "REQ-40"), "REQ-40")));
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
