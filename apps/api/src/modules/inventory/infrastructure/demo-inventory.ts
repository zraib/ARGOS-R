// ============================================================================
// IRIS — mouvements de stock de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : ce que
// les parcs ont envoyé au séisme d'Al Haouz (INC-2616) et aux crues de
// l'Ourika (INC-2617), deux réceptions, un transfert entre parcs et une
// correction d'inventaire. Les stocks des articles de démonstration sont déjà
// ceux d'après ces mouvements : le journal les explique, il ne les rejoue pas.
//
// Chaque mouvement porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire
// ce qui en reste, et garde ceux des opérateurs.
// ============================================================================

import { EQUIPMENT } from "@/modules/domain/catalog.data";
import { SEED_INCIDENTS, SEED_UNITS } from "@/modules/domain/seed.data";
import type { InventoryState, MovementType, StockMovement } from "@/modules/inventory/domain/movements";

interface Person {
  by: string;
  byName: string;
}

const MAGASIN: Person = { by: "demo-magasin", byName: "Adj. K. Ouali" };
const PARC_U1: Person = { by: "demo-parc-u1", byName: "Cne. R. Chraibi" };
const PARC_U2: Person = { by: "demo-parc-u2", byName: "Lt. O. Fikri" };
const PARC_U4: Person = { by: "demo-parc-u4", byName: "Cne. A. Kabbaj" };
const PARC_U5: Person = { by: "demo-parc-u5", byName: "Lt. F. Zeroual" };

/**
 * Les heures sont prises entre l'ouverture du DERNIER des incidents et
 * maintenant, jamais dans le futur : `t(0.5)` tombe à mi-chemin, quelle que
 * soit l'heure du démarrage. Une seule horloge pour tous les mouvements garde
 * l'ordre des numéros : deux horloges (une par incident) se croisaient selon
 * l'heure du jour, et le plus ancien mouvement passait en tête du journal.
 */
function clockFor(incidentIds: readonly string[], now: Date): (frac: number) => string {
  const starts = incidentIds.map((id) => Date.parse(SEED_INCIDENTS.find((i) => i.id === id)?.createdAt ?? "")).filter((t) => !Number.isNaN(t));
  const start = starts.length > 0 ? Math.max(...starts) : now.getTime() - 6 * 3_600_000;
  const span = Math.max(now.getTime() - start, 60_000);
  return (frac) => new Date(start + Math.round(span * frac)).toISOString();
}

const unitName = (id: string) => SEED_UNITS.find((u) => u.id === id)?.nom ?? id;
const incidentLabel = (id: string) => {
  const inc = SEED_INCIDENTS.find((i) => i.id === id);
  return inc ? `${inc.id} · ${inc.titre}` : id;
};

interface DemoMove {
  n: number;
  type: MovementType;
  itemId: string;
  /** Variation du stock de l'article. */
  delta: number;
  at: string;
  who: Person;
  place?: string;
  toUnitId?: string;
  incidentId?: string;
  note?: string;
}

/** Les mouvements de démonstration, du plus ancien au plus récent. */
function demoMoves(now: Date): DemoMove[] {
  const t = clockFor(["INC-2616", "INC-2617"], now);
  return [
    { n: 4448, type: "out", itemId: "EQ-1094", delta: -3, at: t(0.15), who: PARC_U2, place: "Vallée de l'Ourika", incidentId: "INC-2617" },
    { n: 4452, type: "in", itemId: "EQ-1071", delta: 10, at: t(0.2), who: MAGASIN, place: "Réserve santé" },
    { n: 4457, type: "out", itemId: "EQ-1088", delta: -2, at: t(0.3), who: PARC_U4, place: "PC Opérations Amizmiz", incidentId: "INC-2616" },
    { n: 4461, type: "out", itemId: "EQ-1063", delta: -1, at: t(0.4), who: PARC_U5, place: "Zone Al Haouz", incidentId: "INC-2616" },
    { n: 4465, type: "out", itemId: "EQ-1044", delta: -2, at: t(0.5), who: PARC_U2, place: "Zone Al Haouz", incidentId: "INC-2616" },
    { n: 4468, type: "in", itemId: "EQ-1058", delta: 20, at: t(0.6), who: MAGASIN, place: "Base logistique EMG" },
    { n: 4469, type: "adjust", itemId: "EQ-1119", delta: -2, at: t(0.7), who: PARC_U5, note: "Deux citernes percées au déchargement, réformées." },
    { n: 4470, type: "transfer", itemId: "EQ-1012", delta: -4, at: t(0.8), who: PARC_U1, toUnitId: "U2" },
    { n: 4471, type: "out", itemId: "EQ-1031", delta: -12, at: t(0.9), who: PARC_U4, place: "HMC Amizmiz", incidentId: "INC-2616" },
  ];
}

export function demoInventoryState(now: Date): InventoryState {
  const moves = demoMoves(now);
  // Le stock après chaque mouvement, remonté depuis le stock d'aujourd'hui.
  const running = new Map(EQUIPMENT.map((e) => [e.id, e.stock]));
  const after = new Map<number, number>();
  for (const m of [...moves].reverse()) {
    const stock = running.get(m.itemId) ?? 0;
    after.set(m.n, stock);
    running.set(m.itemId, stock - m.delta);
  }

  const movements: StockMovement[] = moves.map((m) => {
    const item = EQUIPMENT.find((e) => e.id === m.itemId);
    const unitId = item?.unitId ?? "";
    const park = unitName(unitId);
    const from = m.type === "in" ? m.place ?? "" : park;
    const to = m.type === "in" ? park : m.type === "out" ? m.place || incidentLabel(m.incidentId ?? "") : m.type === "transfer" ? unitName(m.toUnitId ?? "") : "";
    return {
      id: `MV-${m.n}`,
      type: m.type,
      cause: m.type === "adjust" ? "count" : null,
      itemId: m.itemId,
      item: item?.desig ?? m.itemId,
      cat: item?.cat ?? "",
      unitId,
      unitName: park,
      qty: Math.abs(m.delta),
      delta: m.delta,
      stockAfter: after.get(m.n) ?? 0,
      toUnitId: m.toUnitId ?? null,
      toUnitName: m.toUnitId ? unitName(m.toUnitId) : null,
      // Le parc qui a reçu le transfert ne tient pas d'article semé à ce nom.
      toItemId: null,
      from,
      to,
      incidentId: m.incidentId ?? null,
      note: m.note ?? "",
      at: m.at,
      by: m.who.by,
      byName: m.who.byName,
      seeded: true,
    };
  });
  return { movements: movements.reverse(), seq: Math.max(...moves.map((m) => m.n)) };
}

/** L'état sans les mouvements de démonstration (`SEED_DEMO_DATA=off`). */
export function withoutDemo(state: InventoryState): { state: InventoryState; removed: number } {
  const movements = state.movements.filter((m) => m.seeded !== true);
  return { state: { ...state, movements }, removed: state.movements.length - movements.length };
}
