// ============================================================================
// IRIS — le stock d'un hôpital de campagne (domaine pur, ADR 0056)
//
// Chaque hôpital de campagne tient ses articles : médicaments, sang, oxygène,
// pansements, matériel stérile, vivres. Un article a sa quantité et son seuil :
// en dessous, il est temps de demander.
//
// La quantité ne se change pas à la main : elle bouge par un BON, signé et
// daté, qui porte un ou plusieurs articles.
//   - reçu     (`in`)     : ce qui arrive, et d'où ;
//   - utilisé  (`used`)   : ce que les soins ont consommé ;
//   - cédé     (`sent`)   : ce qui part ailleurs, et où ;
//   - compté   (`count`)  : ce qu'il y a vraiment sur l'étagère ;
//   - ouvert   (`opened`) : la quantité de départ d'un nouvel article.
//
// On ne sort jamais plus que ce qu'il y a. Un bon ne se modifie ni ne
// s'efface : une erreur se corrige en comptant.
//
// Un hôpital replié ne reçoit ni ne consomme plus : il rend ce qui reste.
//
// Une demande faite d'un article (`REQ-…`) se referme par le bon qui note
// l'arrivée : une demande ne se reçoit qu'une fois.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const STOCK_FAMILIES = ["drugs", "blood", "oxygen", "dressing", "sterile", "supplies"] as const;
export type StockFamily = (typeof STOCK_FAMILIES)[number];

/** En quoi l'article se compte. */
export const STOCK_UNITS = ["dose", "bag", "bottle", "box", "piece", "litre", "ration"] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

/** Les bons qu'un compte établit ; `opened` s'écrit tout seul à la création d'un article. */
export const STOCK_GESTURES = ["in", "used", "sent", "count"] as const;
export type StockGesture = (typeof STOCK_GESTURES)[number];
export type StockSlipKind = StockGesture | "opened";

export const STOCK_LIMITS = {
  name: 80,
  place: 120,
  note: 200,
  qty: 100_000,
  /** Articles d'un hôpital de campagne. */
  items: 200,
  /** Articles d'un même bon. */
  rows: 60,
  /** Bons gardés pour toute la station ; les plus anciens sortent au-delà. */
  slips: 20_000,
  /** Bons montrés sur une fiche. */
  shown: 100,
} as const;

export interface StockActor {
  username: string;
  name: string;
}

export interface StockItem {
  /** `ART-n`. */
  id: string;
  fieldId: string;
  name: string;
  family: StockFamily;
  unit: StockUnit;
  qty: number;
  /** Le seuil : en dessous, l'article manque. Zéro : on ne le surveille pas. */
  low: number;
  updatedAt: string;
  updatedByName: string;
  seeded?: boolean;
}

/** Une ligne de bon : l'article tel qu'il se nommait alors. */
export interface StockSlipRow {
  itemId: string;
  name: string;
  unit: StockUnit;
  /** Variation signée. */
  delta: number;
  after: number;
}

export interface StockSlip {
  /** `BS-n`. */
  id: string;
  fieldId: string;
  kind: StockSlipKind;
  at: string;
  by: string;
  byName: string;
  /** Reçu : d'où ; cédé : où. Vide sinon. */
  place: string;
  note: string;
  /** La demande que cette arrivée referme. */
  needId: string | null;
  rows: StockSlipRow[];
  seeded?: boolean;
}

export interface FieldStockState {
  items: StockItem[];
  /** Du plus récent au plus ancien. */
  slips: StockSlip[];
  itemSeq: number;
  slipSeq: number;
}

export const emptyStockState = (): FieldStockState => ({ items: [], slips: [], itemSeq: 0, slipSeq: 0 });

/** Saisie refusée (400). */
export class StockValidationError extends Error {}
/** Hôpital de campagne ou article inconnu (404). */
export class StockNotFoundError extends Error {}
/** Le geste ne tient pas dans l'état présent (409). */
export class StockConflictError extends Error {}

/** Où en est un article. */
export const STOCK_LEVELS = ["ok", "low", "out"] as const;
export type StockLevel = (typeof STOCK_LEVELS)[number];
export function levelOf(i: Pick<StockItem, "qty" | "low">): StockLevel {
  if (i.qty === 0) return "out";
  return i.qty < i.low ? "low" : "ok";
}

export interface NewStockItem {
  name: unknown;
  family: unknown;
  unit: unknown;
  low: unknown;
  /** Quantité de départ. */
  qty?: unknown;
}
export type StockItemChange = Partial<Omit<NewStockItem, "qty">>;

export interface NewSlip {
  kind: unknown;
  rows: unknown;
  place?: unknown;
  note?: unknown;
  needId?: unknown;
}

interface Context {
  fieldId: string;
  /** Ouvert, ou replié. */
  open: boolean;
  actor: StockActor;
  at: string;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;

function text(value: unknown, label: string, max: number, required = false): string {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new StockValidationError(`${label} : texte attendu.`);
  const v = clean(value);
  if (required && !v) throw new StockValidationError(`${label} : obligatoire.`);
  if (v.length > max) throw new StockValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function whole(value: unknown, label: string, min: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > STOCK_LIMITS.qty) {
    throw new StockValidationError(`${label} : un nombre entier entre ${min} et ${STOCK_LIMITS.qty}.`);
  }
  return value;
}

function oneOf<T extends string>(value: unknown, list: readonly T[], label: string): T {
  if (!list.includes(value as T)) throw new StockValidationError(`${label} : ${list.join(", ")}.`);
  return value as T;
}

const itemsOf = (state: FieldStockState, fieldId: string) => state.items.filter((i) => i.fieldId === fieldId);

function itemOf(state: FieldStockState, fieldId: string, itemId: string): StockItem {
  const item = state.items.find((i) => i.id === itemId && i.fieldId === fieldId);
  if (!item) throw new StockNotFoundError(`Article ${itemId} introuvable dans ce stock.`);
  return item;
}

function assertNameFree(state: FieldStockState, fieldId: string, name: string, except?: string): void {
  if (itemsOf(state, fieldId).some((i) => i.id !== except && same(i.name, name))) throw new StockConflictError(`${name} est déjà au stock : ajoutez-y ce qui arrive.`);
}

function write(state: FieldStockState, ctx: Context, slip: Pick<StockSlip, "kind" | "rows"> & Partial<Pick<StockSlip, "place" | "note" | "needId">>): FieldStockState {
  const slipSeq = state.slipSeq + 1;
  const after = new Map(slip.rows.map((r) => [r.itemId, r.after]));
  return {
    ...state,
    slipSeq,
    items: state.items.map((i) => (after.has(i.id) ? { ...i, qty: after.get(i.id)!, updatedAt: ctx.at, updatedByName: ctx.actor.name } : i)),
    slips: [
      { id: `BS-${slipSeq}`, fieldId: ctx.fieldId, at: ctx.at, by: ctx.actor.username, byName: ctx.actor.name, place: "", note: "", needId: null, ...slip },
      ...state.slips,
    ].slice(0, STOCK_LIMITS.slips),
  };
}

/** Un article de plus, avec ce qu'il y en a déjà. */
export function addItem(state: FieldStockState, input: NewStockItem, ctx: Context): FieldStockState {
  if (!ctx.open) throw new StockConflictError("Cet hôpital de campagne est replié : il n'ouvre plus d'article.");
  const name = text(input.name, "Article", STOCK_LIMITS.name, true);
  const family = oneOf(input.family, STOCK_FAMILIES, "Famille");
  const unit = oneOf(input.unit, STOCK_UNITS, "Unité");
  const low = whole(input.low, "Seuil", 0);
  const qty = whole(input.qty ?? 0, "Quantité", 0);
  assertNameFree(state, ctx.fieldId, name);
  if (itemsOf(state, ctx.fieldId).length >= STOCK_LIMITS.items) throw new StockConflictError(`Un hôpital de campagne tient ${STOCK_LIMITS.items} articles au plus.`);
  const itemSeq = state.itemSeq + 1;
  const item: StockItem = { id: `ART-${itemSeq}`, fieldId: ctx.fieldId, name, family, unit, qty, low, updatedAt: ctx.at, updatedByName: ctx.actor.name };
  const next = { ...state, itemSeq, items: [...state.items, item] };
  return qty > 0 ? write(next, ctx, { kind: "opened", rows: [{ itemId: item.id, name, unit, delta: qty, after: qty }] }) : next;
}

/** Le nom, la famille, l'unité ou le seuil ; la quantité ne bouge que par un bon. */
export function editItem(state: FieldStockState, itemId: string, input: StockItemChange, ctx: Context): FieldStockState {
  const item = itemOf(state, ctx.fieldId, itemId);
  const next: StockItem = { ...item };
  if (input.name !== undefined) next.name = text(input.name, "Article", STOCK_LIMITS.name, true);
  if (input.family !== undefined) next.family = oneOf(input.family, STOCK_FAMILIES, "Famille");
  if (input.unit !== undefined) next.unit = oneOf(input.unit, STOCK_UNITS, "Unité");
  if (input.low !== undefined) next.low = whole(input.low, "Seuil", 0);
  assertNameFree(state, ctx.fieldId, next.name, item.id);
  return { ...state, items: state.items.map((i) => (i.id === item.id ? { ...next, updatedAt: ctx.at, updatedByName: ctx.actor.name } : i)) };
}

/** On ne retire un article que lorsqu'il n'y en a plus : ses bons restent au journal. */
export function removeItem(state: FieldStockState, itemId: string, ctx: Context): FieldStockState {
  const item = itemOf(state, ctx.fieldId, itemId);
  if (item.qty > 0) throw new StockConflictError(`Il reste ${item.qty} ${item.name} : notez d'abord où ils sont partis.`);
  return { ...state, items: state.items.filter((i) => i.id !== item.id) };
}

/** Un bon : tout passe, ou rien. */
export function recordSlip(state: FieldStockState, input: NewSlip, ctx: Context): FieldStockState {
  const kind = oneOf(input.kind, STOCK_GESTURES, "Geste");
  if (!ctx.open && (kind === "in" || kind === "used")) {
    throw new StockConflictError("Cet hôpital de campagne est replié : il ne peut plus que céder ou compter ce qui reste.");
  }
  const place = text(input.place, kind === "in" ? "Provenance" : "Destination", STOCK_LIMITS.place, kind === "in" || kind === "sent");
  const note = text(input.note, "Remarque", STOCK_LIMITS.note);
  const needId = kind === "in" ? text(input.needId, "Demande", 40) || null : null;
  if (needId && state.slips.some((s) => s.fieldId === ctx.fieldId && s.needId === needId)) throw new StockConflictError(`L'arrivée de ${needId} est déjà notée.`);

  const raw = Array.isArray(input.rows) ? input.rows : [];
  if (raw.length === 0) throw new StockValidationError("Un bon porte au moins un article.");
  if (raw.length > STOCK_LIMITS.rows) throw new StockValidationError(`Un bon porte ${STOCK_LIMITS.rows} articles au plus.`);
  const rows: StockSlipRow[] = [];
  for (const line of raw as { itemId?: unknown; qty?: unknown }[]) {
    const item = itemOf(state, ctx.fieldId, typeof line?.itemId === "string" ? line.itemId : "");
    if (rows.some((r) => r.itemId === item.id)) throw new StockValidationError(`${item.name} figure deux fois sur ce bon.`);
    const qty = whole(line.qty, item.name, kind === "count" ? 0 : 1);
    if ((kind === "used" || kind === "sent") && qty > item.qty) throw new StockConflictError(`${item.name} : il n'en reste que ${item.qty}.`);
    const after = kind === "count" ? qty : kind === "in" ? item.qty + qty : item.qty - qty;
    if (after > STOCK_LIMITS.qty) throw new StockValidationError(`${item.name} : ${STOCK_LIMITS.qty} au plus.`);
    // Un article compté juste reste sur le bon : « toujours 12 » est une information.
    rows.push({ itemId: item.id, name: item.name, unit: item.unit, delta: after - item.qty, after });
  }
  return write(state, ctx, { kind, rows, place: kind === "in" || kind === "sent" ? place : "", note, needId });
}

/** Une fiche retirée emporte son stock et ses bons. */
export function forgetField(state: FieldStockState, fieldId: string): FieldStockState {
  return { ...state, items: state.items.filter((i) => i.fieldId !== fieldId), slips: state.slips.filter((s) => s.fieldId !== fieldId) };
}

/** Combien d'articles manquent, hôpital par hôpital. */
export function shortOf(state: FieldStockState): Map<string, number> {
  const out = new Map<string, number>();
  for (const i of state.items) if (levelOf(i) !== "ok") out.set(i.fieldId, (out.get(i.fieldId) ?? 0) + 1);
  return out;
}

/** Ce que les soins ont consommé depuis `since`, article par article. */
export function usedSince(slips: readonly StockSlip[], fieldId: string, since: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of slips) {
    if (s.fieldId !== fieldId || s.kind !== "used" || s.at < since) continue;
    for (const r of s.rows) out.set(r.itemId, (out.get(r.itemId) ?? 0) - r.delta);
  }
  return out;
}

const LEVEL_RANK: Record<StockLevel, number> = { out: 0, low: 1, ok: 2 };
/** Ce qui manque d'abord, puis par famille et par nom. */
export function compareItems(a: StockItem, b: StockItem): number {
  return LEVEL_RANK[levelOf(a)] - LEVEL_RANK[levelOf(b)] || STOCK_FAMILIES.indexOf(a.family) - STOCK_FAMILIES.indexOf(b.family) || a.name.localeCompare(b.name, "fr");
}

// --- relecture de l'état enregistré ------------------------------------------

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0);
const number = (id: string, prefix: string) => (id.startsWith(prefix) ? Number(id.slice(prefix.length)) || 0 : 0);

/** Une ligne illisible est écartée ; les compteurs ne repartent jamais en arrière. */
export function restoreStockState(raw: unknown): FieldStockState {
  if (!raw || typeof raw !== "object") return emptyStockState();
  const r = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  const unit = (v: unknown): StockUnit => (STOCK_UNITS.includes(v as StockUnit) ? (v as StockUnit) : "piece");
  const seeded = (v: unknown) => (v === true ? { seeded: true } : {});
  const items = list(r.items)
    .filter((i) => number(str(i.id), "ART-") > 0 && str(i.fieldId) && str(i.name))
    .map((i): StockItem => ({
      id: str(i.id),
      fieldId: str(i.fieldId),
      name: str(i.name),
      family: STOCK_FAMILIES.includes(i.family as StockFamily) ? (i.family as StockFamily) : "supplies",
      unit: unit(i.unit),
      qty: Math.max(0, int(i.qty)),
      low: Math.max(0, int(i.low)),
      updatedAt: str(i.updatedAt),
      updatedByName: str(i.updatedByName),
      ...seeded(i.seeded),
    }));
  const kinds: readonly string[] = [...STOCK_GESTURES, "opened"];
  const slips = list(r.slips)
    .filter((s) => number(str(s.id), "BS-") > 0 && str(s.fieldId) && kinds.includes(str(s.kind)) && !Number.isNaN(Date.parse(str(s.at))))
    .map((s): StockSlip => ({
      id: str(s.id),
      fieldId: str(s.fieldId),
      kind: str(s.kind) as StockSlipKind,
      at: str(s.at),
      by: str(s.by),
      byName: str(s.byName),
      place: str(s.place),
      note: str(s.note),
      needId: str(s.needId) || null,
      rows: list(s.rows).map((x) => ({ itemId: str(x.itemId), name: str(x.name), unit: unit(x.unit), delta: int(x.delta), after: Math.max(0, int(x.after)) })),
      ...seeded(s.seeded),
    }))
    .slice(0, STOCK_LIMITS.slips);
  return {
    items,
    slips,
    itemSeq: Math.max(int(r.itemSeq), ...items.map((i) => number(i.id, "ART-"))),
    slipSeq: Math.max(int(r.slipSeq), ...slips.map((s) => number(s.id, "BS-"))),
  };
}
