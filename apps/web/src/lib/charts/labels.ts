// ============================================================================
// IRIS — où écrire le nom d'une ville sur un croquis chargé (pur)
//
// Une ville repère tombe souvent là où sont les hôpitaux : son nom, posé
// contre son point, disparaît sous les pastilles. On essaie donc des places
// autour du point, de la plus proche à la plus lointaine, et l'on garde celle
// que les pastilles gênent le moins. Un nom écrit loin de son point lui reste
// tenu par un trait fin.
// ============================================================================

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Bubble {
  x: number;
  y: number;
  r: number;
}

export interface LabelAsk {
  name: string;
  /** Le point de la ville. */
  x: number;
  y: number;
  /** Ville de la côte atlantique : son nom s'écrit d'abord côté océan. */
  sea?: boolean;
}

export interface PlacedLabel extends LabelAsk {
  box: Box;
  /** Bout du trait qui relie le nom à son point ; absent quand ils se touchent presque. */
  tie?: { x: number; y: number };
}

/** Corps 11 : largeur moyenne d'une lettre, hauteur d'une ligne. */
const LETTER = 6.2;
const LINE = 12;
/** Marge entre un nom et le bord, une pastille ou un autre nom. */
const AIR = 2;
const REACH = [7, 15, 24, 34, 46, 60] as const;
/** Au-delà, le nom ne touche plus son point : un trait les relie. */
const TIED = 15;
/** Point d'une ville. */
const DOT = 2;
/** Ce que coûte un pixel d'éloignement, face à un pixel de nom couvert. */
const FAR = 0.12;

const EAST = [[1, 0], [0.8, -0.6], [0.8, 0.6], [0, -1], [0, 1], [-1, 0], [-0.8, -0.6], [-0.8, 0.6]] as const;
const WEST = EAST.map(([dx, dy]) => [-dx, dy] as const);

// La hauteur de ligne porte déjà son interligne : pas de marge en plus.
const crosses = (a: Box, b: Box) => a.x0 < b.x1 + AIR && b.x0 < a.x1 + AIR && a.y0 < b.y1 && b.y0 < a.y1;

/** De combien de pixels cette pastille mord sur le nom. */
function bite(b: Box, o: Bubble): number {
  const dx = Math.max(b.x0 - o.x, 0, o.x - b.x1);
  const dy = Math.max(b.y0 - o.y, 0, o.y - b.y1);
  return Math.max(0, o.r + AIR - Math.hypot(dx, dy));
}

function boxAt(a: LabelAsk, dx: number, dy: number, reach: number): Box {
  const w = a.name.length * LETTER;
  const x = a.x + dx * reach;
  const y = a.y + dy * reach;
  const x0 = dx > 0 ? x : dx < 0 ? x - w : x - w / 2;
  // Au-dessus et au-dessous, c'est le bord du nom qui est à `reach` du point.
  const cy = dx === 0 ? y + (dy * LINE) / 2 : y;
  return { x0, y0: cy - LINE / 2, x1: x0 + w, y1: cy + LINE / 2 };
}

/**
 * Place les noms dans `w × h`, dans l'ordre reçu : le plus utile d'abord. Un
 * nom ne couvre jamais un autre nom ni une zone `taken` ; celui qui n'a aucune
 * place n'est pas écrit.
 */
export function placeLabels(asks: readonly LabelAsk[], bubbles: readonly Bubble[], w: number, h: number, taken: readonly Box[] = []): PlacedLabel[] {
  const used: Box[] = [...taken];
  const out: PlacedLabel[] = [];
  for (const a of asks) {
    // Le point d'une autre ville gêne comme une pastille : le couvrir ferait lire le nom à sa place.
    const dots = asks.filter((o) => o !== a).map((o) => ({ x: o.x, y: o.y, r: DOT }));
    const around = [...bubbles, ...dots];
    let best: { box: Box; cost: number; reach: number } | null = null;
    for (const reach of REACH) {
      for (const [dx, dy] of a.sea ? WEST : EAST) {
        const box = boxAt(a, dx, dy, reach);
        if (box.x0 < AIR || box.y0 < AIR || box.x1 > w - AIR || box.y1 > h - AIR) continue;
        if (used.some((u) => crosses(u, box))) continue;
        const cost = reach * FAR + around.reduce((s, o) => s + bite(box, o), 0);
        if (!best || cost < best.cost) best = { box, cost, reach };
      }
    }
    if (!best) continue;
    const { box } = best;
    used.push(box);
    const tie = { x: Math.min(Math.max(a.x, box.x0), box.x1), y: Math.min(Math.max(a.y, box.y0), box.y1) };
    out.push({ ...a, box, ...(best.reach >= TIED ? { tie } : {}) });
  }
  return out;
}
