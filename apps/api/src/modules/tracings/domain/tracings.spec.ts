import {
  TracingConflictError,
  TracingValidationError,
  areaKm2,
  drawTracing,
  editTracing,
  emptyTracingsState,
  eraseTracing,
  findTracing,
  liftTracing,
  measureOf,
  placeTracing,
  restoreTracingsState,
  selfCrossing,
  type LngLat,
  type TracingInput,
} from "@/modules/tracings/domain/tracings";

const AT = "2026-12-31T10:00:00.000Z";
const LATER = "2026-12-31T11:00:00.000Z";
const SEC = { by: "h.amrani", byName: "H. Amrani", byRole: "pct_securite" };
const CARRE: LngLat[] = [[-8.45, 31.05], [-8.43, 31.05], [-8.43, 31.07], [-8.45, 31.07]];
const zone: TracingInput = { incidentId: "INC-1", kind: "perimeter", rule: "rescue", name: "Douar Tikht", points: CARRE };
const barrage: TracingInput = { incidentId: "INC-1", kind: "roadblock", rule: "closed", name: "PK 12", points: [[-8.44, 31.06]] };
const drawn = (input: TracingInput, active = false) => drawTracing(emptyTracingsState(), input, "pct", SEC, AT, active);

describe("Tracés d'une opération", () => {
  it("naît prévu, passe en place, puis se lève en gardant qui et pourquoi", () => {
    const { state, tracing } = drawn(barrage);
    expect(tracing).toMatchObject({ id: "TRC-1", state: "planned", desk: "pct", steps: [{ step: "drawn" }] });
    const placed = placeTracing(state, "TRC-1", SEC, LATER);
    expect(() => placeTracing(placed, "TRC-1", SEC, LATER)).toThrow(TracingConflictError);
    expect(() => eraseTracing(placed, "TRC-1")).toThrow(/se lève/);
    const lifted = liftTracing(placed, "TRC-1", " La piste est rouverte. ", SEC, LATER);
    expect(findTracing(lifted, "TRC-1")).toMatchObject({ state: "lifted", steps: [{ step: "drawn" }, { step: "active" }, { step: "lifted", note: "La piste est rouverte." }] });
    expect(() => editTracing(lifted, "TRC-1", { name: "Autre" }, SEC, LATER)).toThrow(TracingConflictError);
  });

  it("seulement prévu, il s'efface et ne se lève pas", () => {
    const { state } = drawn(barrage);
    expect(() => liftTracing(state, "TRC-1", undefined, SEC, LATER)).toThrow(/effacez-le/);
    expect(eraseTracing(state, "TRC-1").items).toHaveLength(0);
  });

  it("vérifie la forme selon la sorte", () => {
    const refused = (i: Partial<TracingInput>, base = zone) => expect(() => drawn({ ...base, ...i })).toThrow(TracingValidationError);
    refused({ points: CARRE.slice(0, 2) });
    refused({ points: [CARRE[0]] });
    refused({ points: [CARRE[0]], radiusM: 5 });
    refused({ radiusM: 500 });
    refused({ points: [CARRE[0], CARRE[2], CARRE[1], CARRE[3]] });
    refused({ rule: "closed" });
    refused({ name: "  " });
    refused({ points: [[200, 31], [-8, 31], [-8, 32]] });
    refused({ points: CARRE }, barrage);
    refused({ kind: "route", rule: "rescue", points: [CARRE[0]] });
    refused({ kind: "route", rule: "rescue", points: CARRE, unitId: "U3" });
    refused({ line: CARRE });
    expect(drawn({ ...zone, points: [...CARRE, CARRE[0]] }).tracing.points).toHaveLength(4);
    expect(drawn({ ...zone, points: [CARRE[0]], radiusM: 500 }).tracing).toMatchObject({ radiusM: 500, points: [CARRE[0]] });
  });

  it("un nom ne sert qu'une fois parmi les tracés qui tiennent encore", () => {
    const { state } = drawn(barrage, true);
    expect(() => drawTracing(state, { ...barrage, name: "pk 12" }, "pct", SEC, AT)).toThrow(TracingConflictError);
    expect(drawTracing(state, { ...barrage, incidentId: "INC-2" }, "pct", SEC, AT).tracing.id).toBe("TRC-2");
    expect(drawTracing(liftTracing(state, "TRC-1", undefined, SEC, AT), barrage, "pct", SEC, AT).tracing.id).toBe("TRC-2");
  });

  it("déplacé alors qu'il est en place, il garde la trace du déplacement ; renommé, non", () => {
    const { state } = drawn({ ...barrage, unitId: "U3", note: "Deux véhicules" }, true);
    const renamed = findTracing(editTracing(state, "TRC-1", { name: "PK 13" }, SEC, LATER), "TRC-1");
    expect(renamed).toMatchObject({ name: "PK 13", unitId: "U3", note: "Deux véhicules" });
    expect(renamed.steps).toHaveLength(2);
    const moved = findTracing(editTracing(state, "TRC-1", { points: [[-8.5, 31.1]], unitId: "", note: "" }, SEC, LATER), "TRC-1");
    expect(moved.steps.at(-1)).toMatchObject({ step: "moved", at: LATER });
    expect(moved.unitId).toBeUndefined();
    expect(moved.note).toBeUndefined();
  });

  it("un cercle devient un contour, et inversement", () => {
    const { state } = drawn({ ...zone, points: [CARRE[0]], radiusM: 500 });
    const outline = editTracing(state, "TRC-1", { points: CARRE }, SEC, LATER);
    expect(findTracing(outline, "TRC-1").radiusM).toBeUndefined();
    expect(findTracing(editTracing(outline, "TRC-1", { points: [CARRE[1]], radiusM: 800 }, SEC, LATER), "TRC-1")).toMatchObject({ radiusM: 800 });
    expect(findTracing(editTracing(state, "TRC-1", { radiusM: 900 }, SEC, LATER), "TRC-1")).toMatchObject({ radiusM: 900, points: [CARRE[0]] });
  });

  it("mesure la surface et la longueur", () => {
    expect(areaKm2(CARRE)).toBeCloseTo(4.24, 1);
    expect(selfCrossing(CARRE)).toBe(false);
    expect(measureOf({ kind: "perimeter", points: [CARRE[0]], radiusM: 1000 })).toEqual({ areaKm2: 3.14 });
    expect(measureOf({ kind: "route", points: [[-8, 31], [-8, 32]] }).km).toBeCloseTo(111.2, 1);
    expect(measureOf({ kind: "route", points: [[-8, 31], [-8, 32]], line: [[-8, 31], [-8.5, 31.5], [-8, 32]] }).km).toBeGreaterThan(120);
  });

  it("relit un état enregistré, sans ce qui n'est pas un tracé", () => {
    const { state } = drawn(zone);
    expect(restoreTracingsState({ ...state, items: [...state.items, { id: "x" }, null] })).toEqual(state);
    expect(restoreTracingsState(null)).toEqual(emptyTracingsState());
  });
});
