import { SKETCH_LIMITS, SketchValidationError, addSketch, editSketch, emptySketchesState, restoreSketchesState, type SketchInput, type SketchesState } from "@/modules/sketches/domain/sketches";

const me = { by: "a", byName: "A", byRole: "far_chef" };
const at = "2027-01-01T10:00:00.000Z";
const input: SketchInput = { kind: "line", color: "blue", points: [[-8, 31], [-8.1, 31.1]], audience: "side" };
const add = (over: Partial<SketchInput>, state: SketchesState = emptySketchesState()) => addSketch(state, { ...input, ...over }, "military", me, at);

describe("Croquis — domaine", () => {
  it("garde chaque sorte avec sa forme", () => {
    expect(add({}).sketch).toMatchObject({ id: "CRQ-1", kind: "line", label: "", side: "military", by: "a" });
    expect(add({ kind: "circle", points: [[-8, 31]], radiusM: 500 }).sketch.radiusM).toBe(500);
    // Un contour rendu fermé perd son sommet en double.
    expect(add({ kind: "zone", points: [[0, 0], [1, 0], [1, 1], [0, 0]] }).sketch.points).toHaveLength(3);
    expect(add({ kind: "text", points: [[-8, 31]], label: " PC ici " }).sketch.label).toBe("PC ici");
  });

  it.each<[string, Partial<SketchInput>]>([
    ["un trait d'un seul point", { points: [[-8, 31]] }],
    ["un trait dont les deux points se confondent", { points: [[-8, 31], [-8, 31]] }],
    ["une zone de deux sommets", { kind: "zone" }],
    ["un texte vide", { kind: "text", points: [[-8, 31]], label: " " }],
    ["un cercle sans rayon", { kind: "circle", points: [[-8, 31]] }],
    ["un rayon sur un trait", { radiusM: 500 }],
    ["une position hors du globe", { points: [[-8, 31], [-8, 131]] }],
    ["un trait trop détaillé", { points: Array.from({ length: SKETCH_LIMITS.points + 1 }, (_, i) => [i / 100, 31]) }],
  ])("refuse %s", (_, over) => {
    expect(() => add(over)).toThrow(SketchValidationError);
  });

  it("reprend un croquis sans perdre ce qu'on ne change pas, et un texte vide efface", () => {
    const { state } = add({ label: "Axe", note: "À revoir", incidentId: "INC-1" });
    const one = editSketch(state, "CRQ-1", { color: "red" }, me, at).sketch;
    expect(one).toMatchObject({ label: "Axe", note: "À revoir", incidentId: "INC-1", color: "red", points: input.points, edited: { by: "a", at } });
    const two = editSketch(state, "CRQ-1", { label: "", note: "", incidentId: "" }, me, at).sketch;
    expect(two.label).toBe("");
    expect(two).not.toHaveProperty("note");
    expect(two).not.toHaveProperty("incidentId");
  });

  it("borne ce qu'un compte laisse sur la carte", () => {
    let state = emptySketchesState();
    for (let i = 0; i < SKETCH_LIMITS.perAccount; i++) state = add({}, state).state;
    expect(() => add({}, state)).toThrow(SketchValidationError);
  });

  it("relit un état en laissant de côté ce qui n'est pas un croquis", () => {
    const { state } = add({});
    const back = restoreSketchesState({ items: [...state.items, { id: "x" }, null], nextNumber: 1 });
    expect(back.items).toHaveLength(1);
    expect(back.nextNumber).toBe(2);
  });
});
