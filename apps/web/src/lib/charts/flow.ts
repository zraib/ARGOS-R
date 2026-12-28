// ============================================================================
// IRIS — mise en page d'un schéma de flux (qui envoie quoi, vers où)
//
// Deux colonnes : les origines à gauche, les destinations à droite, un ruban
// par lien dont l'épaisseur est la quantité. Pur : des hauteurs et des tracés,
// le composant ne fait que dessiner.
// ============================================================================

export interface FlowLink {
  from: string;
  to: string;
  value: number;
}

export interface FlowNode {
  key: string;
  value: number;
  y: number;
  h: number;
}

export interface FlowRibbon extends FlowLink {
  /** Haut du ruban au départ et à l'arrivée, et son épaisseur. */
  y0: number;
  y1: number;
  h: number;
}

export interface FlowLayout {
  left: FlowNode[];
  right: FlowNode[];
  ribbons: FlowRibbon[];
  height: number;
}

/** Totaux par clé, les plus gros d'abord ; `last` ferme la liste, quel que soit son poids (« Autres »). */
function totals(links: readonly FlowLink[], side: "from" | "to", last?: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const l of links) map.set(l[side], (map.get(l[side]) ?? 0) + l.value);
  return new Map([...map.entries()].sort((a, b) => Number(a[0] === last) - Number(b[0] === last) || b[1] - a[1] || a[0].localeCompare(b[0])));
}

/**
 * Range un flux sur `minRow` pixels au moins par nœud : le nom d'une petite
 * origine reste lisible, l'échelle des épaisseurs reste la même partout.
 */
export function layoutFlow(links: readonly FlowLink[], opts: { minRow: number; gap: number; unit: number; last?: string }): FlowLayout {
  const { minRow, gap, unit, last } = opts;
  const place = (side: "from" | "to") => {
    let y = 0;
    return [...totals(links, side, last)].map(([key, value]) => {
      const row = Math.max(minRow, value * unit);
      const node = { key, value, y: y + (row - value * unit) / 2, h: value * unit };
      y += row + gap;
      return node;
    });
  };
  const left = place("from");
  const right = place("to");
  const bottom = (nodes: FlowNode[]) => (nodes.length ? nodes[nodes.length - 1].y + nodes[nodes.length - 1].h + Math.max(0, (minRow - nodes[nodes.length - 1].h) / 2) : 0);
  const height = Math.max(bottom(left), bottom(right));
  // La colonne la plus courte se centre en face de l'autre.
  for (const nodes of [left, right]) {
    const shift = (height - bottom(nodes)) / 2;
    for (const n of nodes) n.y += shift;
  }
  const at = new Map([...left.map((n) => [`from:${n.key}`, n.y] as const), ...right.map((n) => [`to:${n.key}`, n.y] as const)]);
  const rank = (nodes: FlowNode[]) => new Map(nodes.map((n, i) => [n.key, i]));
  const [rl, rr] = [rank(left), rank(right)];
  const ribbons = [...links]
    .filter((l) => l.value > 0)
    .sort((a, b) => rl.get(a.from)! - rl.get(b.from)! || rr.get(a.to)! - rr.get(b.to)!)
    .map((l) => {
      const h = l.value * unit;
      const y0 = at.get(`from:${l.from}`)!;
      const y1 = at.get(`to:${l.to}`)!;
      at.set(`from:${l.from}`, y0 + h);
      at.set(`to:${l.to}`, y1 + h);
      return { ...l, y0, y1, h };
    });
  return { left, right, ribbons, height };
}

/** Garde les `max` plus grosses origines ; les autres se fondent sous une même clé. */
export function foldFlow(links: readonly FlowLink[], max: number, restKey: string): FlowLink[] {
  const order = [...totals(links, "from").keys()];
  if (order.length <= max) return [...links];
  const kept = new Set(order.slice(0, max - 1));
  const map = new Map<string, FlowLink>();
  for (const l of links) {
    const from = kept.has(l.from) ? l.from : restKey;
    const key = `${from}→${l.to}`;
    const cur = map.get(key);
    map.set(key, { from, to: l.to, value: (cur?.value ?? 0) + l.value });
  }
  return [...map.values()];
}
