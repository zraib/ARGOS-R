// ============================================================================
// IRIS — journal des mouvements de stock : règles du domaine
// ============================================================================

import {
  MOVEMENT_LIMITS,
  MovementStateError,
  MovementValidationError,
  compareMovements,
  deltaOf,
  readMovementInput,
  recordMovement,
  restoreInventoryState,
  type InventoryState,
  type MovementItem,
} from "@/modules/inventory/domain/movements";

const ITEM: MovementItem = { id: "EQ-1094", desig: "Motopompe thermique", cat: "Hydraulique", unitId: "U2", stock: 9 };
const ACTOR = { username: "resp.parc", name: "Cne. A. Kabbaj" };
const EMPTY: InventoryState = { movements: [], seq: 0 };

describe("Mouvements de stock — saisie", () => {
  it("relit une entrée, une sortie, un transfert et une correction", () => {
    expect(readMovementInput({ type: "in", itemId: " EQ-1094 ", qty: 5, place: "  Base   logistique " })).toEqual({
      type: "in",
      itemId: "EQ-1094",
      amount: 5,
      place: "Base logistique",
      toUnitId: "",
      incidentId: "",
      note: "",
    });
    expect(readMovementInput({ type: "out", itemId: "EQ-1094", qty: 2, incidentId: "INC-2616" }).incidentId).toBe("INC-2616");
    expect(readMovementInput({ type: "transfer", itemId: "EQ-1094", qty: 1, toUnitId: "U1", place: "ignoré" })).toMatchObject({ toUnitId: "U1", place: "" });
    expect(readMovementInput({ type: "adjust", itemId: "EQ-1094", counted: 0, note: "Comptage" })).toMatchObject({ amount: 0, note: "Comptage" });
  });

  it("refuse une nature inconnue, une quantité nulle ou fractionnaire, un texte trop long", () => {
    expect(() => readMovementInput({ type: "loss", itemId: "EQ-1094", qty: 1 })).toThrow(MovementValidationError);
    expect(() => readMovementInput({ type: "in", itemId: "", qty: 1, place: "x" })).toThrow(/article est requis/);
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: 0, place: "x" })).toThrow(/Quantité/);
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: 1.5, place: "x" })).toThrow(/Quantité/);
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: MOVEMENT_LIMITS.qty + 1, place: "x" })).toThrow(/Quantité/);
    expect(() => readMovementInput({ type: "adjust", itemId: "EQ-1094", counted: -1, note: "x" })).toThrow(/Stock compté/);
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: 1, place: "x".repeat(MOVEMENT_LIMITS.placeChars + 1) })).toThrow(/Source/);
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: 1, place: "x", note: "n".repeat(MOVEMENT_LIMITS.noteChars + 1) })).toThrow(/Note/);
  });

  it("chaque nature dit ce qu'elle exige", () => {
    expect(() => readMovementInput({ type: "in", itemId: "EQ-1094", qty: 1 })).toThrow(/d'où vient/);
    expect(() => readMovementInput({ type: "out", itemId: "EQ-1094", qty: 1 })).toThrow(/où va/);
    expect(() => readMovementInput({ type: "transfer", itemId: "EQ-1094", qty: 1 })).toThrow(/quel parc reçoit/);
    expect(() => readMovementInput({ type: "adjust", itemId: "EQ-1094", counted: 3 })).toThrow(/pourquoi/);
  });
});

describe("Mouvements de stock — variation du stock", () => {
  const req = (input: Parameters<typeof readMovementInput>[0]) => readMovementInput(input);

  it("une entrée ajoute, une sortie et un transfert retirent, une correction ramène au compté", () => {
    expect(deltaOf(req({ type: "in", itemId: ITEM.id, qty: 4, place: "Base" }), ITEM)).toBe(4);
    expect(deltaOf(req({ type: "out", itemId: ITEM.id, qty: 9, place: "Zone" }), ITEM)).toBe(-9);
    expect(deltaOf(req({ type: "transfer", itemId: ITEM.id, qty: 2, toUnitId: "U1" }), ITEM)).toBe(-2);
    expect(deltaOf(req({ type: "adjust", itemId: ITEM.id, counted: 6, note: "Comptage" }), ITEM)).toBe(-3);
    expect(deltaOf(req({ type: "adjust", itemId: ITEM.id, counted: 12, note: "Comptage" }), ITEM)).toBe(3);
  });

  it("ne prend jamais plus que le stock, et une correction doit changer quelque chose", () => {
    expect(() => deltaOf(req({ type: "out", itemId: ITEM.id, qty: 10, place: "Zone" }), ITEM)).toThrow(MovementStateError);
    expect(() => deltaOf(req({ type: "transfer", itemId: ITEM.id, qty: 10, toUnitId: "U1" }), ITEM)).toThrow(/Stock insuffisant : 9/);
    expect(() => deltaOf(req({ type: "adjust", itemId: ITEM.id, counted: 9, note: "Comptage" }), ITEM)).toThrow(/rien à corriger/);
  });

  it("un transfert va vers un autre parc", () => {
    expect(() => deltaOf(req({ type: "transfer", itemId: ITEM.id, qty: 1, toUnitId: "U2" }), ITEM)).toThrow(/autre parc/);
  });
});

describe("Mouvements de stock — journal", () => {
  const facts = (id: string, at: string, delta: number) => ({
    id,
    type: "out" as const,
    cause: null,
    item: ITEM,
    unitName: "3e Bataillon du Génie",
    delta,
    stockAfter: ITEM.stock + delta,
    from: "3e Bataillon du Génie",
    to: "Zone Al Haouz",
    incidentId: "INC-2616",
    note: "",
    at,
    actor: ACTOR,
  });

  it("inscrit en tête, avec la quantité positive et l'écart signé", () => {
    const one = recordMovement(EMPTY, facts("MV-1", "2026-12-15T08:00:00.000Z", -3), 1);
    const two = recordMovement(one, facts("MV-2", "2026-12-15T09:00:00.000Z", -2), 2);
    expect(two.seq).toBe(2);
    expect(two.movements.map((m) => m.id)).toEqual(["MV-2", "MV-1"]);
    expect(two.movements[1]).toMatchObject({ qty: 3, delta: -3, stockAfter: 6, unitId: "U2", item: "Motopompe thermique", by: "resp.parc", byName: "Cne. A. Kabbaj", cause: null });
    // L'état d'avant n'est pas touché.
    expect(one.movements).toHaveLength(1);
  });

  it("une correction porte sa cause, comptage par défaut", () => {
    const s = recordMovement(EMPTY, { ...facts("MV-1", "2026-12-15T08:00:00.000Z", 2), type: "adjust" }, 1);
    expect(s.movements[0].cause).toBe("count");
    const c = recordMovement(EMPTY, { ...facts("MV-1", "2026-12-15T08:00:00.000Z", 2), type: "adjust", cause: "created" }, 1);
    expect(c.movements[0].cause).toBe("created");
  });

  it("garde au plus la limite, les plus anciens sortent", () => {
    let s = EMPTY;
    const kept = MOVEMENT_LIMITS.kept;
    s = { movements: Array.from({ length: kept }, (_, i) => recordMovement(EMPTY, facts(`MV-${kept - i}`, "2026-12-15T08:00:00.000Z", -1), 1).movements[0]), seq: kept };
    s = recordMovement(s, facts(`MV-${kept + 1}`, "2026-12-15T09:00:00.000Z", -1), kept + 1);
    expect(s.movements).toHaveLength(kept);
    expect(s.movements[0].id).toBe(`MV-${kept + 1}`);
    expect(s.movements.some((m) => m.id === "MV-1")).toBe(false);
  });

  it("se trie du plus récent au plus ancien, puis par numéro", () => {
    const a = recordMovement(EMPTY, facts("MV-1", "2026-12-15T08:00:00.000Z", -1), 1).movements[0];
    const b = recordMovement(EMPTY, facts("MV-2", "2026-12-15T08:00:00.000Z", -1), 2).movements[0];
    const c = recordMovement(EMPTY, facts("MV-3", "2026-12-15T07:00:00.000Z", -1), 3).movements[0];
    expect([a, c, b].sort(compareMovements).map((m) => m.id)).toEqual(["MV-2", "MV-1", "MV-3"]);
  });

  it("relit un état enregistré, écarte l'illisible, reprend le numéro le plus haut", () => {
    const s = recordMovement(EMPTY, facts("MV-7", "2026-12-15T08:00:00.000Z", -1), 7);
    const raw = JSON.parse(JSON.stringify({ ...s, seq: 3, movements: [...s.movements, { id: "X" }, { id: "MV-9", type: "in", at: "pas une date" }, null] }));
    const restored = restoreInventoryState(raw);
    expect(restored.movements.map((m) => m.id)).toEqual(["MV-7"]);
    expect(restored.seq).toBe(7);
    expect(restoreInventoryState(null)).toEqual({ movements: [], seq: 0 });
    expect(restoreInventoryState({ movements: [{ ...s.movements[0], type: "adjust", cause: "oups" }] }).movements[0].cause).toBe("count");
  });
});
