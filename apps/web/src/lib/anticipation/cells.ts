// ============================================================================
// IRIS — le pays découpé autour de ses chefs-lieux (pur)
//
// Chaque point du pays est rattaché au chef-lieu le plus proche : la station
// n'a pas les limites administratives des provinces, elle a leurs chefs-lieux,
// et c'est là que la météo est lue. Une cellule est donc la zone dont ce point
// parle. Découpage par demi-plans : pour 75 points, rien à installer.
// ============================================================================

export interface Pt {
  x: number;
  y: number;
}

/** Un côté de cellule ; `with` : la cellule de l'autre côté, `null` au bord du cadre. */
export interface Side {
  a: Pt;
  b: Pt;
  with: string | null;
}

export interface Cell {
  key: string;
  sides: Side[];
}

interface Corner extends Pt {
  /** La cellule voisine le long du côté qui part de ce coin. */
  next: string | null;
}

/** Garde d'un polygone la part plus proche de `p` que de `q`. */
function clip(poly: readonly Corner[], p: Pt, q: Pt, key: string): Corner[] {
  // Positif : plus proche de `q`.
  const f = (c: Pt) => (c.x - p.x) ** 2 + (c.y - p.y) ** 2 - (c.x - q.x) ** 2 - (c.y - q.y) ** 2;
  const out: Corner[] = [];
  poly.forEach((c, i) => {
    const n = poly[(i + 1) % poly.length];
    const [fc, fn] = [f(c), f(n)];
    if (fc <= 0) out.push(c);
    if (fc <= 0 === fn <= 0) return;
    const t = fc / (fc - fn);
    const cut = { x: c.x + t * (n.x - c.x), y: c.y + t * (n.y - c.y) };
    // En sortant, on suit la frontière avec `q` ; en rentrant, on reprend le côté d'origine.
    out.push({ ...cut, next: fc <= 0 ? key : c.next });
  });
  return out;
}

/** Un coin où quatre cellules se touchent laisse un côté de longueur nulle. */
const long = (s: Side) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 0.01;

/** Les cellules de ces points dans un cadre `w × h`. */
export function cellsOf(points: readonly (Pt & { key: string })[], w: number, h: number): Cell[] {
  return points.map((p) => {
    let poly: Corner[] = [
      { x: 0, y: 0, next: null },
      { x: w, y: 0, next: null },
      { x: w, y: h, next: null },
      { x: 0, y: h, next: null },
    ];
    for (const q of points) if (q.key !== p.key && poly.length > 0) poly = clip(poly, p, q, q.key);
    return { key: p.key, sides: poly.map((c, i) => ({ a: { x: c.x, y: c.y }, b: poly[(i + 1) % poly.length], with: c.next })).filter(long) };
  });
}

const at = (p: Pt) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

/** Le tracé fermé d'une cellule. */
export const cellPath = (c: Cell): string => (c.sides.length < 3 ? "" : `M${c.sides.map((s) => at(s.a)).join("L")}Z`);

/** Les frontières entre deux groupes de cellules (les régions), chacune une fois. */
export function bordersPath(cells: readonly Cell[], groupOf: (key: string) => string): string {
  return cells
    .flatMap((c) => c.sides.filter((s) => s.with !== null && c.key < s.with && groupOf(c.key) !== groupOf(s.with)))
    .map((s) => `M${at(s.a)}L${at(s.b)}`)
    .join("");
}
