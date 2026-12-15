// ============================================================================
// IRIS — journal des mouvements de stock : types du contrat et lectures pures
//
// Les mouvements viennent de `/inventory/movements` (ADR 0025), les articles
// et leurs stocks du catalogue (`/catalog`). Ce fichier ne fait que les
// ranger et vérifier une saisie avant l'envoi : les règles qui comptent sont
// celles du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { EquipItem } from "@/lib/data/modules";

type Schemas = components["schemas"];

/** Le journal tel que `/inventory/movements` le sert. */
export type InventoryBoardView = Schemas["InventoryBoardView"];
export type StockMovement = Schemas["MovementView"];
export type MovementType = StockMovement["type"];
export type AdjustCause = NonNullable<StockMovement["cause"]>;

export const MOVEMENT_TYPES: readonly MovementType[] = ["in", "out", "transfer", "adjust"];

/** Bornes du serveur (`MOVEMENT_LIMITS`). */
export const MOVEMENT_LIMITS = { place: 120, note: 200, qty: 100_000 } as const;

/** Un parc d'équipement : l'unité qui le tient et ses articles. */
export interface Park {
  unitId: string;
  name: string;
  items: EquipItem[];
}

/**
 * Les parcs de la station, triés par nom : ceux que le serveur nomme (un
 * transfert peut aller vers un parc encore vide), et ceux qui ont des articles.
 */
export function parksOf(equipment: readonly EquipItem[], refs: readonly { unitId: string; name: string }[]): Park[] {
  const parks = new Map<string, Park>();
  for (const r of refs) parks.set(r.unitId, { unitId: r.unitId, name: r.name, items: [] });
  for (const e of equipment) {
    const p = parks.get(e.unitId) ?? { unitId: e.unitId, name: e.unit || e.unitId, items: [] };
    p.items.push(e);
    parks.set(e.unitId, p);
  }
  for (const p of parks.values()) p.items.sort((a, b) => a.desig.localeCompare(b.desig, "fr"));
  return [...parks.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Les mouvements qui contiennent le motif (article, lieux, auteur, note, numéro). */
export function filterMovements(movements: readonly StockMovement[], query: string): StockMovement[] {
  const motif = query.trim().toLocaleLowerCase();
  if (!motif) return [...movements];
  return movements.filter((m) =>
    [m.id, m.itemId, m.item, m.cat, m.unitName, m.from, m.to, m.byName, m.note, m.incidentId ?? ""].join(" ").toLocaleLowerCase().includes(motif),
  );
}

/** La saisie d'un mouvement, telle que le formulaire la tient. */
export interface MovementDraft {
  type: MovementType;
  itemId: string;
  /** Quantité (entrée, sortie, transfert) ou stock compté (correction). */
  amount: number | null;
  place: string;
  toUnitId: string;
  incidentId: string;
  note: string;
}

/** Ce qui manque ou ne tient pas dans une saisie, avant tout envoi. */
export type DraftProblem = "item" | "amount" | "too_much" | "same_count" | "place" | "to_park" | "note" | null;

/** Vérifie une saisie comme le serveur le fera ; `item` est l'article choisi. */
export function draftProblem(d: MovementDraft, item: EquipItem | undefined): DraftProblem {
  if (!item) return "item";
  const a = d.amount;
  if (a === null || !Number.isInteger(a) || a < (d.type === "adjust" ? 0 : 1) || a > MOVEMENT_LIMITS.qty) return "amount";
  if ((d.type === "out" || d.type === "transfer") && a > item.stock) return "too_much";
  if (d.type === "adjust" && a === item.stock) return "same_count";
  if (d.type === "in" && !d.place.trim()) return "place";
  if (d.type === "out" && !d.place.trim() && !d.incidentId) return "place";
  if (d.type === "transfer" && (!d.toUnitId || d.toUnitId === item.unitId)) return "to_park";
  if (d.type === "adjust" && !d.note.trim()) return "note";
  return null;
}

/** Le corps envoyé au serveur : seuls les champs de la nature choisie. */
export function movementBody(d: MovementDraft) {
  const note = d.note.trim();
  const base = { type: d.type, itemId: d.itemId, ...(note ? { note } : {}) };
  switch (d.type) {
    case "in":
      return { ...base, qty: d.amount ?? 0, place: d.place.trim() };
    case "out":
      return { ...base, qty: d.amount ?? 0, ...(d.place.trim() ? { place: d.place.trim() } : {}), ...(d.incidentId ? { incidentId: d.incidentId } : {}) };
    case "transfer":
      return { ...base, qty: d.amount ?? 0, toUnitId: d.toUnitId };
    case "adjust":
      return { ...base, counted: d.amount ?? 0 };
  }
}

/** L'identifiant du mouvement qu'un geste vient d'inscrire : celui qui n'était pas là avant. */
export function recordedId(before: readonly StockMovement[], after: readonly StockMovement[]): string | null {
  const known = new Set(before.map((m) => m.id));
  return after.find((m) => !known.has(m.id))?.id ?? null;
}
