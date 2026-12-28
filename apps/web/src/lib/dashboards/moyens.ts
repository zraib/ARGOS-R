// ============================================================================
// IRIS — tableau de bord des Moyens et équipement : lectures pures
// ============================================================================

import type { MovementType, StockMovement } from "@/lib/inventory";
import { isFree, type StockEntry, type VehicleCard } from "@/lib/registres";
import { HOLDER_KINDS, type HolderKind, type VehicleKind } from "@/lib/roster";

export interface FleetHealth {
  total: number;
  /** En état de rouler : ni en maintenance, ni hors service. */
  running: number;
  free: number;
  /** Taux de disponibilité technique (0–100) ; `null` sans véhicule. */
  rate: number | null;
}

export function fleetHealth(vehicles: readonly VehicleCard[]): FleetHealth {
  const total = vehicles.length;
  const running = vehicles.filter((v) => v.status !== "maintenance" && v.status !== "out_of_service").length;
  return { total, running, free: vehicles.filter(isFree).length, rate: total > 0 ? Math.round((100 * running) / total) : null };
}

/** Libres sur possédés, par catégorie de véhicule et par nature d'entité. */
export function fleetMatrix(vehicles: readonly VehicleCard[], order: readonly VehicleKind[]): { kind: VehicleKind; free: number; total: number; cells: Record<HolderKind, { free: number; total: number }> }[] {
  const cellOf = (list: readonly VehicleCard[]) => ({ free: list.filter(isFree).length, total: list.length });
  return order
    .map((kind) => {
      const rows = vehicles.filter((v) => v.kind === kind);
      return { kind, ...cellOf(rows), cells: Object.fromEntries(HOLDER_KINDS.map((k) => [k, cellOf(rows.filter((v) => v.holderKind === k))])) as Record<HolderKind, { free: number; total: number }> };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || order.indexOf(a.kind) - order.indexOf(b.kind));
}

export interface StockCover {
  entry: StockEntry;
  /** Stock rapporté au seuil, en points : 100 = au seuil. */
  cover: number;
  missing: number;
}

/** Chaque article rapporté à SON seuil, le plus démuni d'abord. Un article sans seuil n'a pas de repère : il n'y figure pas. */
export function stockCover(stock: readonly StockEntry[]): StockCover[] {
  return stock
    .filter((s) => s.threshold > 0)
    .map((entry) => ({ entry, cover: Math.round((100 * entry.stock) / entry.threshold), missing: Math.max(0, entry.threshold - entry.stock) }))
    .sort((a, b) => a.cover - b.cover || b.missing - a.missing || a.entry.desig.localeCompare(b.entry.desig, "fr"));
}

export interface MovementDay {
  /** Minuit du jour, à l'heure du poste. */
  day: number;
  counts: Record<MovementType, number>;
  total: number;
}

/** Les mouvements de stock par jour et par nature sur `days` jours finissant aujourd'hui, jours sans mouvement compris. */
export function movementsByDay(movements: readonly StockMovement[], now: Date, days = 7): MovementDay[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const out = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() - (days - 1 - i));
    return { day: d.getTime(), counts: { in: 0, out: 0, transfer: 0, adjust: 0 } as Record<MovementType, number>, total: 0 };
  });
  for (const m of movements) {
    const d = new Date(m.at);
    d.setHours(0, 0, 0, 0);
    const row = out.find((r) => r.day === d.getTime());
    if (!row) continue;
    row.counts[m.type] += 1;
    row.total += 1;
  }
  return out;
}
