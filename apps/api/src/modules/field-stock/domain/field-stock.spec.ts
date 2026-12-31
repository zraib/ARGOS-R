import {
  StockConflictError,
  StockNotFoundError,
  StockValidationError,
  addItem,
  compareItems,
  editItem,
  emptyStockState,
  forgetField,
  levelOf,
  recordSlip,
  removeItem,
  restoreStockState,
  shortOf,
  usedSince,
  type FieldStockState,
} from "@/modules/field-stock/domain/field-stock";

const ctx = (over: Partial<Parameters<typeof addItem>[2]> = {}) => ({ fieldId: "FH-1", open: true, at: "2026-12-31T10:00:00.000Z", actor: { username: "n", name: "Méd. Cdt. N" }, ...over });
const BLOOD = { name: "Sang O négatif", family: "blood", unit: "bag", low: 12, qty: 20 };
const qtyOf = (s: FieldStockState, id: string) => s.items.find((i) => i.id === id)?.qty;

describe("Stock d'un hôpital de campagne — règles", () => {
  const start = addItem(addItem(emptyStockState(), BLOOD, ctx()), { ...BLOOD, name: "Oxygène", family: "oxygen", unit: "bottle", qty: 0 }, ctx());

  it("ouvre un article avec ce qu'il y en a, sur un bon ; sans quantité, aucun bon", () => {
    expect(start.items.map((i) => [i.id, i.qty])).toEqual([["ART-1", 20], ["ART-2", 0]]);
    expect(start.slips).toEqual([expect.objectContaining({ id: "BS-1", kind: "opened", rows: [expect.objectContaining({ delta: 20, after: 20 })] })]);
    expect(() => addItem(start, { ...BLOOD, name: "  sang o NÉGATIF " }, ctx())).toThrow(StockConflictError);
    expect(() => addItem(start, { ...BLOOD, name: "Plasma", unit: "caisse" }, ctx())).toThrow(StockValidationError);
    // Le même nom, dans un autre hôpital de campagne, est un autre article.
    expect(addItem(start, BLOOD, ctx({ fieldId: "FH-2" })).items).toHaveLength(3);
  });

  it("un bon fait bouger plusieurs articles d'un coup, ou aucun", () => {
    const got = recordSlip(start, { kind: "in", place: "Avicenne", rows: [{ itemId: "ART-1", qty: 5 }, { itemId: "ART-2", qty: 8 }] }, ctx());
    expect([qtyOf(got, "ART-1"), qtyOf(got, "ART-2")]).toEqual([25, 8]);
    expect(() => recordSlip(got, { kind: "used", rows: [{ itemId: "ART-1", qty: 1 }, { itemId: "ART-2", qty: 9 }] }, ctx())).toThrow("il n'en reste que 8");
    expect(() => recordSlip(got, { kind: "used", rows: [{ itemId: "ART-1", qty: 1 }, { itemId: "ART-1", qty: 1 }] }, ctx())).toThrow(StockValidationError);
    expect(() => recordSlip(got, { kind: "used", rows: [] }, ctx())).toThrow(StockValidationError);
    expect(() => recordSlip(got, { kind: "used", rows: [{ itemId: "ART-1", qty: 0 }] }, ctx())).toThrow(StockValidationError);
    expect(() => recordSlip(got, { kind: "used", rows: [{ itemId: "ART-9", qty: 1 }] }, ctx())).toThrow(StockNotFoundError);
    // L'article d'un autre hôpital n'existe pas ici.
    expect(() => recordSlip(got, { kind: "used", rows: [{ itemId: "ART-1", qty: 1 }] }, ctx({ fieldId: "FH-2" }))).toThrow(StockNotFoundError);
  });

  it("dit d'où vient ce qui arrive, où part ce qui est cédé, et compte même ce qui n'a pas bougé", () => {
    expect(() => recordSlip(start, { kind: "in", rows: [{ itemId: "ART-1", qty: 5 }] }, ctx())).toThrow("Provenance");
    expect(() => recordSlip(start, { kind: "sent", rows: [{ itemId: "ART-1", qty: 5 }] }, ctx())).toThrow("Destination");
    const counted = recordSlip(start, { kind: "count", place: "ignoré", rows: [{ itemId: "ART-1", qty: 20 }, { itemId: "ART-2", qty: 3 }] }, ctx());
    expect(counted.slips[0]).toMatchObject({ kind: "count", place: "", rows: [{ delta: 0, after: 20 }, { delta: 3, after: 3 }] });
  });

  it("l'arrivée d'une demande ne se note qu'une fois", () => {
    const slip = { kind: "in", place: "Avicenne", needId: "REQ-7", rows: [{ itemId: "ART-1", qty: 5 }] };
    const got = recordSlip(start, slip, ctx());
    expect(got.slips[0].needId).toBe("REQ-7");
    expect(() => recordSlip(got, slip, ctx())).toThrow(StockConflictError);
    expect(recordSlip(start, { ...slip, kind: "used" }, ctx()).slips[0].needId).toBeNull();
  });

  it("replié, il ne reçoit ni ne consomme : il cède ou compte ce qui reste", () => {
    const shut = ctx({ open: false });
    expect(() => recordSlip(start, { kind: "in", place: "x", rows: [{ itemId: "ART-1", qty: 5 }] }, shut)).toThrow(StockConflictError);
    expect(() => recordSlip(start, { kind: "used", rows: [{ itemId: "ART-1", qty: 5 }] }, shut)).toThrow(StockConflictError);
    expect(() => addItem(start, { ...BLOOD, name: "Plasma" }, shut)).toThrow(StockConflictError);
    expect(qtyOf(recordSlip(start, { kind: "sent", place: "Avicenne", rows: [{ itemId: "ART-1", qty: 20 }] }, shut), "ART-1")).toBe(0);
  });

  it("un article se renomme sans changer de quantité, et ne se retire qu'épuisé", () => {
    const renamed = editItem(start, "ART-1", { name: "Sang O−", low: 5 }, ctx());
    expect(renamed.items[0]).toMatchObject({ name: "Sang O−", low: 5, qty: 20, family: "blood" });
    expect(() => editItem(start, "ART-1", { name: "oxygène" }, ctx())).toThrow(StockConflictError);
    expect(() => removeItem(start, "ART-1", ctx())).toThrow("Il reste 20");
    const gone = removeItem(start, "ART-2", ctx());
    expect(gone.items.map((i) => i.id)).toEqual(["ART-1"]);
    // Un numéro retiré ne resservira pas.
    expect(addItem(gone, { ...BLOOD, name: "Plasma" }, ctx()).items[1].id).toBe("ART-3");
  });

  it("sait ce qui manque, et ce que les soins ont pris depuis hier", () => {
    expect([levelOf({ qty: 0, low: 0 }), levelOf({ qty: 11, low: 12 }), levelOf({ qty: 12, low: 12 })]).toEqual(["out", "low", "ok"]);
    const used = recordSlip(start, { kind: "used", rows: [{ itemId: "ART-1", qty: 9 }] }, ctx());
    expect([...shortOf(used)]).toEqual([["FH-1", 2]]);
    expect([...used.items].sort(compareItems).map((i) => i.id)).toEqual(["ART-2", "ART-1"]);
    expect(usedSince(used.slips, "FH-1", "2026-12-31T00:00:00.000Z").get("ART-1")).toBe(9);
    expect(usedSince(used.slips, "FH-1", "2026-12-31T11:00:00.000Z").size).toBe(0);
  });

  it("se relit tel qu'écrit, écarte l'illisible et ne reprend jamais un numéro", () => {
    const got = recordSlip(start, { kind: "used", rows: [{ itemId: "ART-1", qty: 9 }] }, ctx());
    expect(restoreStockState(JSON.parse(JSON.stringify(got)))).toEqual(got);
    const bad = restoreStockState({ items: [{ id: "ART-7", fieldId: "FH-1", name: "X", qty: -4 }, { id: "Y" }, null], slips: [{ id: "BS-9", fieldId: "FH-1", kind: "volé", at: "2026" }], itemSeq: 2 });
    expect(bad).toMatchObject({ items: [{ id: "ART-7", qty: 0, family: "supplies", unit: "piece" }], slips: [], itemSeq: 7 });
    expect(restoreStockState(null)).toEqual(emptyStockState());
    expect(forgetField(got, "FH-1")).toMatchObject({ items: [], slips: [], itemSeq: 2 });
  });
});
