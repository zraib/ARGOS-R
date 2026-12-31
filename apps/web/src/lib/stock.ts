// ============================================================================
// IRIS — le stock d'un hôpital de campagne, vu de l'écran (ADR 0056)
//
// Règles pures : ce qui attend un geste, ce qu'un bon laisse au stock, ce qui
// reste à recevoir d'une demande. Le serveur tient les quantités et refuse ce
// qui ne tient pas ; ici on le dit avant l'envoi.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { NewStockSlipBody } from "@/lib/api-client";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { POSTE_TABS, type RequestKey, type Todo } from "@/lib/poste";
import type { Signal } from "@/components/console/signal";

type Schemas = components["schemas"];
export type FieldStock = Schemas["FieldStockView"];
export type StockItem = Schemas["StockItemView"];
export type StockSlip = Schemas["StockSlipView"];
export type StockFamily = StockItem["family"];
export type StockUnit = StockItem["unit"];
export type StockLevel = StockItem["level"];
export type SlipKind = NewStockSlipBody["kind"];

export const STOCK_FAMILIES: readonly StockFamily[] = ["drugs", "blood", "oxygen", "dressing", "sterile", "supplies"];
export const STOCK_UNITS: readonly StockUnit[] = ["dose", "bag", "bottle", "box", "piece", "litre", "ration"];
export const SLIP_KINDS: readonly SlipKind[] = ["used", "in", "sent", "count"];
/** Bornes du serveur (`STOCK_LIMITS`). */
export const STOCK_MAX = { name: 80, place: 120, note: 200, qty: 100_000, rows: 60 } as const;

export const LEVEL_SIGNAL: Record<StockLevel, Signal> = { out: "crit", low: "warn", ok: "ok" };

/** Comment on demande un article de cette famille. */
export const FAMILY_REQUEST: Record<StockFamily, RequestKey> = { drugs: "drugs", blood: "blood", oxygen: "oxygen", dressing: "drugs", sterile: "drugs", supplies: "water" };

/** Une quantité et son unité, accordées : « 1 poche », « 12 poches ». */
export function counted(forms: string, n: number, shown: string, lang: string): string {
  const list = forms.split("|");
  const rule = new Intl.PluralRules(lang).select(n);
  const index = list.length < 5 ? (rule === "one" ? 0 : 1) : ({ zero: 4, one: 0, two: 1, few: 2, many: 3, other: 4 } as const)[rule];
  return list[index].replace("{n}", shown);
}

/** Deux fois le seuil : au-delà, la jauge est pleine. Sans seuil, elle ne dit rien. */
export function fill(item: Pick<StockItem, "qty" | "low">): number | null {
  return item.low > 0 ? Math.min(100, (item.qty / (item.low * 2)) * 100) : null;
}

/** De quoi revenir au double du seuil ; un article sans seuil se demande par dix. */
export function suggested(item: Pick<StockItem, "qty" | "low">): number {
  return item.low > 0 ? Math.max(1, item.low * 2 - item.qty) : 10;
}

/** Les quantités d'un bon en préparation : seuls les articles touchés y figurent. */
export type SlipDraft = Readonly<Record<string, number>>;

/** Ce qu'il restera de l'article, une fois le bon passé. */
export function afterSlip(kind: SlipKind, item: Pick<StockItem, "qty">, qty: number): number {
  if (kind === "count") return qty;
  return kind === "in" ? item.qty + qty : item.qty - qty;
}

/** Les lignes du bon : un comptage garde un article compté juste, les autres gestes ignorent les zéros. */
export function slipRows(kind: SlipKind, items: readonly StockItem[], draft: SlipDraft): { item: StockItem; qty: number; after: number }[] {
  return items
    .filter((i) => draft[i.id] !== undefined && (kind === "count" || draft[i.id] > 0))
    .map((item) => ({ item, qty: draft[item.id], after: afterSlip(kind, item, draft[item.id]) }));
}

/** Les articles d'un geste : on n'utilise ni ne cède ce qu'on n'a plus. */
export function slipItems(kind: SlipKind, items: readonly StockItem[]): StockItem[] {
  return kind === "used" || kind === "sent" ? items.filter((i) => i.qty > 0) : [...items];
}

/** La demande en attente pour cet article. */
export function askedFor(item: Pick<StockItem, "id">, requests: readonly DispatchNeed[]): DispatchNeed | undefined {
  return requests.find((r) => r.status === "open" && r.supply?.itemId === item.id);
}

/** Les demandes qui ont reçu une réponse et dont l'arrivée n'est pas encore notée. */
export function toReceive(stock: Pick<FieldStock, "items" | "received">, requests: readonly DispatchNeed[]): { need: DispatchNeed; item: StockItem; qty: number }[] {
  return requests.flatMap((need) => {
    if ((need.status !== "served" && need.status !== "settled") || !need.supply || stock.received.includes(need.id)) return [];
    const item = stock.items.find((i) => i.id === need.supply!.itemId);
    return item ? [{ need, item, qty: need.supply.qty }] : [];
  });
}

/** Les endroits déjà nommés, le plus récent d'abord : on ne retape pas « Hôpital Militaire Avicenne ». */
export function knownPlaces(slips: readonly StockSlip[], kind: SlipKind, first?: string): string[] {
  const places = slips.filter((s) => s.kind === kind && s.place).map((s) => s.place);
  return [...new Set([...(first ? [first] : []), ...places])].slice(0, 4);
}

/** Ce que le stock demande de faire, pour « Aujourd'hui ». */
export function stockTodos(stock: FieldStock | null, requests: readonly DispatchNeed[]): Todo[] {
  if (!stock) return [];
  const tab = POSTE_TABS.stock;
  if (!stock.open) {
    const left = stock.items.filter((i) => i.qty > 0).length;
    return left > 0 ? [{ key: "stock_return", signal: "warn", vars: { n: left }, tab }] : [];
  }
  const out: Todo[] = [];
  const due = toReceive(stock, requests).length;
  if (due > 0) out.push({ key: "stock_receive", signal: "warn", vars: { n: due }, tab });
  // Un article déjà demandé attend la réponse, pas un geste.
  const waits = (i: StockItem) => askedFor(i, requests) || toReceive(stock, requests).some((r) => r.item.id === i.id);
  const short = stock.items.filter((i) => !waits(i));
  const empty = short.filter((i) => i.level === "out").length;
  const low = short.filter((i) => i.level === "low").length;
  if (empty > 0) out.push({ key: "stock_out", signal: "crit", vars: { n: empty }, tab });
  if (low > 0) out.push({ key: "stock_low", signal: "warn", vars: { n: low }, tab });
  return out;
}
