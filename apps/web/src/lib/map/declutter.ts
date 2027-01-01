// ============================================================================
// lib/map/declutter.ts — quand la carte est chargée, qui reste et qui s'efface
//
// Comme sur une carte grand public : un repère garde son dessin et son nom
// s'il a la place ; sans place pour le nom, il garde son dessin ; sans place
// du tout, il devient un petit point de sa couleur. On se sert par rang
// (`PIN_RANK`) : une opération ne s'efface jamais devant un hôpital. Rien ne
// disparaît, un point se choisit comme un repère, et s'approcher rend tout.
//
// Calcul PUR, en pixels d'écran : rejoué quand la vue s'arrête.
// ============================================================================

export type PinLevel = "full" | "icon" | "dot";

export interface Placed {
  id: string;
  /** Le point du lieu, à l'écran. */
  x: number;
  y: number;
  /** Décalage du repère par rapport à ce point. */
  dx?: number;
  dy?: number;
  size: number;
  height: number;
  /** Le repère est posé sur sa pointe (goutte) plutôt que centré. */
  tip?: boolean;
  label?: string;
  rank: number;
  /** Jamais réduit : l'élément choisi. */
  pinned?: boolean;
  /** Son nom se pose avec lui, avant les repères moins importants : une opération se lit par son nom. */
  named?: boolean;
}

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** Deux repères peuvent se mordre un peu : bord à bord, la carte respirerait trop. */
const BITE = 5;
/** La largeur d'un nom : 116 px au plus, sur deux lignes (voir `pins.css`). */
export const LABEL_MAX = 116;
const CHAR = 6.1;
const LINE = 13.5;

export function labelSize(text: string): { w: number; h: number } {
  const width = text.length * CHAR;
  return width <= LABEL_MAX ? { w: width, h: LINE } : { w: LABEL_MAX, h: LINE * 2 };
}

const meets = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function bodyOf(p: Placed, bite: number): Box {
  const cx = p.x + (p.dx ?? 0);
  const bottom = p.y + (p.dy ?? 0) + (p.tip ? 0 : p.height / 2);
  return { l: cx - p.size / 2 + bite, r: cx + p.size / 2 - bite, t: bottom - p.height + bite, b: bottom - bite };
}

function labelOf(p: Placed): Box | null {
  if (!p.label) return null;
  const { w, h } = labelSize(p.label);
  const body = bodyOf(p, 0);
  const cx = (body.l + body.r) / 2;
  return { l: cx - w / 2, r: cx + w / 2, t: body.b + 2, b: body.b + 2 + h };
}

/** Le niveau de chaque repère. Ceux qui sortent de l'écran gardent le leur : on ne les voit pas. */
export function declutter(pins: readonly Placed[], view: { width: number; height: number }): Map<string, PinLevel> {
  const out = new Map<string, PinLevel>();
  const order = [...pins].sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.rank - a.rank || a.id.localeCompare(b.id));
  const bodies: Box[] = [];
  const names: Box[] = [];
  const standing: Placed[] = [];
  const margin = 60;
  const nameFits = (p: Placed, name: Box) => {
    const own = bodyOf(p, BITE);
    return !names.some((o) => meets(name, o)) && !bodies.some((o) => (o.l !== own.l || o.t !== own.t) && meets(name, o));
  };
  for (const p of order) {
    if (p.x < -margin || p.y < -margin || p.x > view.width + margin || p.y > view.height + margin) {
      out.set(p.id, "icon");
      continue;
    }
    const body = bodyOf(p, BITE);
    if (!p.pinned && (bodies.some((o) => meets(body, o)) || names.some((o) => meets(body, o)))) {
      out.set(p.id, "dot");
      continue;
    }
    bodies.push(body);
    const name = p.named || p.pinned ? labelOf(p) : null;
    if (name && (p.pinned || nameFits(p, name))) {
      names.push(name);
      out.set(p.id, "full");
    } else standing.push(p);
  }
  for (const p of standing) {
    const name = labelOf(p);
    const fits = name !== null && nameFits(p, name);
    if (fits) names.push(name);
    out.set(p.id, fits ? "full" : "icon");
  }
  return out;
}

/** La place d'une unité arrivée sur zone : en rangées de quatre, sous la pointe de son opération. */
export function onSiteSlot(rank: number, count: number): [number, number] {
  const row = Math.floor(rank / 4);
  const inRow = Math.min(4, count - row * 4);
  return [Math.round(((rank % 4) - (inRow - 1) / 2) * 32), 46 + row * 32];
}
