import { describe, expect, it } from "vitest";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { STOCK_AR } from "@/lib/i18n/areas/stock.ar";
import { STOCK_FR } from "@/lib/i18n/areas/stock.fr";
import { STOCK_UNITS, askedFor, counted, fill, knownPlaces, slipItems, slipRows, stockTodos, suggested, toReceive, type FieldStock, type StockItem } from "@/lib/stock";

const item = (id: string, qty: number, low: number, over: Partial<StockItem> = {}): StockItem => ({
  id, name: id, family: "blood", unit: "bag", qty, low, level: qty === 0 ? "out" : qty < low ? "low" : "ok", usedDay: 0, updatedAt: "", updatedByName: "", ...over,
});
const stock = (items: StockItem[], over: Partial<FieldStock> = {}): FieldStock => ({ fieldId: "FH-1", canKeep: true, open: true, items, slips: [], total: 0, received: [], ...over });
const need = (id: string, itemId: string, status: DispatchNeed["status"], qty = 20) => ({ id, status, supply: { itemId, qty } }) as unknown as DispatchNeed;

describe("Stock d'un hôpital de campagne — écran", () => {
  it("accorde la quantité dans chaque langue, pour chaque unité", () => {
    expect([0, 1, 12].map((n) => counted(STOCK_FR.units.bag, n, String(n), "fr"))).toEqual(["0 poche", "1 poche", "12 poches"]);
    expect([0, 1, 2, 5, 12, 100].map((n) => counted(STOCK_AR.units.bag, n, String(n), "ar"))).toEqual(["0 كيس", "كيس واحد", "كيسان", "5 أكياس", "12 كيسًا", "100 كيس"]);
    for (const u of STOCK_UNITS) {
      expect(STOCK_FR.units[u].split("|")).toHaveLength(2);
      expect(STOCK_AR.units[u].split("|")).toHaveLength(5);
    }
  });

  it("propose de revenir au double du seuil, et remplit la jauge à ce niveau", () => {
    expect([suggested({ qty: 0, low: 12 }), suggested({ qty: 30, low: 12 }), suggested({ qty: 0, low: 0 })]).toEqual([24, 1, 10]);
    expect([fill({ qty: 6, low: 12 }), fill({ qty: 90, low: 12 }), fill({ qty: 9, low: 0 })]).toEqual([25, 100, null]);
  });

  it("un bon dit ce qu'il restera ; un comptage garde un article compté juste", () => {
    const items = [item("A", 10, 0), item("B", 0, 0)];
    expect(slipItems("used", items).map((i) => i.id)).toEqual(["A"]);
    expect(slipItems("in", items)).toHaveLength(2);
    expect(slipRows("used", items, { A: 4, B: 0 }).map((r) => [r.item.id, r.after])).toEqual([["A", 6]]);
    expect(slipRows("in", items, { B: 4 }).map((r) => r.after)).toEqual([4]);
    expect(slipRows("count", items, { B: 0 }).map((r) => r.after)).toEqual([0]);
  });

  it("propose les endroits déjà notés, l'hôpital de rattachement d'abord, sans répétition", () => {
    const slips = [{ kind: "in", place: "Base" }, { kind: "sent", place: "Ailleurs" }, { kind: "in", place: "Avicenne" }] as FieldStock["slips"];
    expect(knownPlaces(slips, "in", "Avicenne")).toEqual(["Avicenne", "Base"]);
    expect(knownPlaces(slips, "sent")).toEqual(["Ailleurs"]);
  });

  it("« Aujourd'hui » : ce qui manque, sauf ce qui est déjà demandé ; puis l'arrivée à noter", () => {
    const s = stock([item("A", 0, 12), item("B", 4, 12), item("C", 40, 12)]);
    expect(stockTodos(s, []).map((t) => [t.key, t.vars?.n])).toEqual([["stock_out", 1], ["stock_low", 1]]);
    const asked = [need("REQ-1", "A", "open")];
    expect(askedFor(s.items[0], asked)?.id).toBe("REQ-1");
    expect(stockTodos(s, asked).map((t) => t.key)).toEqual(["stock_low"]);
    const answered = [need("REQ-1", "A", "settled"), need("REQ-2", "Z", "served"), need("REQ-3", "B", "cancelled")];
    expect(toReceive(s, answered).map((r) => [r.need.id, r.qty])).toEqual([["REQ-1", 20]]);
    expect(stockTodos(s, answered).map((t) => t.key)).toEqual(["stock_receive", "stock_low"]);
    expect(toReceive({ ...s, received: ["REQ-1"] }, answered)).toEqual([]);
  });

  it("replié, il ne reste qu'à rendre le stock", () => {
    expect(stockTodos(stock([item("A", 0, 12), item("B", 4, 12)], { open: false }), []).map((t) => [t.key, t.vars?.n])).toEqual([["stock_return", 1]]);
    expect(stockTodos(stock([item("A", 0, 12)], { open: false }), [])).toEqual([]);
    expect(stockTodos(null, [])).toEqual([]);
  });
});
