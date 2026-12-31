// ============================================================================
// IRIS — le stock de démonstration des hôpitaux de campagne d'Al Haouz
//
// Chaque article part de ce que l'hôpital a reçu à son déploiement, est
// consommé en deux fois, et finit à la quantité tenue : les bons et le stock
// racontent la même chose. À Amizmiz, le sang est épuisé et l'oxygène passe
// sous son seuil.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { FieldStockState, StockFamily, StockItem, StockSlip, StockSlipRow, StockUnit } from "@/modules/field-stock/domain/field-stock";

type DemoItem = [name: string, family: StockFamily, unit: StockUnit, received: number, used: number, low: number];

const BASE: DemoItem[] = [
  ["Morphine 10 mg", "drugs", "dose", 200, 84, 60],
  ["Antibiotique injectable", "drugs", "dose", 160, 72, 50],
  ["Oxygène, bouteille 5 L", "oxygen", "bottle", 24, 9, 8],
  ["Compresses stériles", "dressing", "box", 120, 46, 30],
  ["Soluté 500 mL", "dressing", "bag", 220, 95, 60],
  ["Kit de chirurgie", "sterile", "piece", 30, 12, 10],
  ["Eau potable", "supplies", "litre", 2000, 850, 500],
];

interface DemoSite {
  id: string;
  /** Reçu il y a tant d'heures, au plus. */
  hours: number;
  from: string;
  by: string;
  byName: string;
  /** Les articles en plus. */
  more: DemoItem[];
  /** Ceux qui ont davantage servi ici. */
  used: Record<string, number>;
}

const SITES: DemoSite[] = [
  {
    id: "FH-1", hours: 20, from: "Hôpital Militaire Avicenne", by: "n.zerouali", byName: DEMO_PEOPLE.hopitalCampagne,
    more: [["Sang O négatif", "blood", "bag", 30, 30, 12], ["Attelles", "sterile", "piece", 60, 41, 15]],
    used: { "Oxygène, bouteille 5 L": 19, "Morphine 10 mg": 152 },
  },
  {
    id: "FH-2", hours: 19, from: "Hôpital Militaire Avicenne", by: "demo-sante", byName: "Dr. L. Benjelloun",
    more: [["Sang O négatif", "blood", "bag", 20, 13, 8]], used: { "Compresses stériles": 97 },
  },
  { id: "FH-3", hours: 18, from: "Base logistique d'Agadir", by: "demo-logistique", byName: DEMO_PEOPLE.farLogistique, more: [], used: {} },
  { id: "FH-4", hours: 17, from: "Pharmacie régionale de Marrakech", by: "demo-sante", byName: "Dr. L. Benjelloun", more: [["Lait infantile", "supplies", "box", 40, 22, 12]], used: {} },
  { id: "FH-5", hours: 16, from: "Pharmacie régionale de Marrakech", by: "demo-sante", byName: "Dr. L. Benjelloun", more: [], used: { "Eau potable": 1620 } },
];

const HOUR = 3_600_000;

/** `openedAt` : quand cet hôpital de campagne a été déployé ; rien n'y arrive avant, et celui qui n'existe plus n'a pas de stock. */
export function demoStockState(now: Date, openedAt: (fieldId: string) => string | undefined): FieldStockState {
  const items: StockItem[] = [];
  const drafts: Omit<StockSlip, "id">[] = [];

  for (const site of SITES) {
    const opened = Date.parse(openedAt(site.id) ?? "");
    if (Number.isNaN(opened)) continue;
    const start = Math.max(now.getTime() - site.hours * HOUR, opened);
    // Reçu au déploiement, consommé à mi-chemin, puis il y a peu.
    const at = (part: number) => new Date(start + (now.getTime() - start) * part).toISOString();
    const rows = [...BASE, ...site.more].map(([name, family, unit, received, used, low]) => {
      const spent = site.used[name] ?? used;
      const item: StockItem = {
        id: `ART-${items.length + 1}`, fieldId: site.id, name, family, unit, qty: received - spent, low,
        updatedAt: at(0.85), updatedByName: site.byName, seeded: true,
      };
      items.push(item);
      return { item, received, first: Math.floor(spent * 0.6), spent };
    });
    const slip = (kind: StockSlip["kind"], part: number, place: string, note: string, line: (r: (typeof rows)[number]) => [delta: number, after: number]) => {
      const lines = rows.map((r): StockSlipRow => {
        const [delta, after] = line(r);
        return { itemId: r.item.id, name: r.item.name, unit: r.item.unit, delta, after };
      });
      drafts.push({ fieldId: site.id, kind, at: at(part), by: site.by, byName: site.byName, place, note, needId: null, rows: lines, seeded: true });
    };
    slip("in", 0.02, site.from, "Dotation de déploiement", (r) => [r.received, r.received]);
    slip("used", 0.5, "", "", (r) => [-r.first, r.received - r.first]);
    slip("used", 0.85, "", "", (r) => [r.first - r.spent, r.item.qty]);
  }

  // Numérotés dans l'ordre du temps, comme s'ils avaient été établis l'un après l'autre.
  const slips = drafts.sort((a, b) => a.at.localeCompare(b.at)).map((s, i): StockSlip => ({ id: `BS-${i + 1}`, ...s })).reverse();
  return { items, slips, itemSeq: items.length, slipSeq: slips.length };
}
