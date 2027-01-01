// ============================================================================
// IRIS — le contour d'une emprise calculée sur une grille
//
// Un feu ou une crue calculés couvrent des cellules ; la fiche d'un scénario
// en garde le contour, un anneau de quelques dizaines de points. Ce module le
// tire de la grille : la tache qui contient le point de départ (ses cellules
// se touchent par un côté ou par un coin), son bord extérieur suivi le long
// des côtés des cellules, puis allégé sans s'écarter de plus d'une tolérance.
// Pur.
// ============================================================================

import { TILE, tileFracToLngLat, type DemGrid } from "@/lib/flood/grid";
import type { PixelBox } from "@/lib/sim/spread";

type Pt = [number, number];

/**
 * Le bord extérieur de la tache de cellules « dedans » qui contient la cellule
 * (`sx`, `sy`), en coins de cellules, fermé (premier point répété). `null` si
 * la cellule de départ n'est pas dedans.
 */
export function outline(inside: (x: number, y: number) => boolean, box: PixelBox, sx: number, sy: number): Pt[] | null {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  if (w <= 0 || h <= 0 || sx < box.x0 || sy < box.y0 || sx >= box.x1 || sy >= box.y1 || !inside(sx, sy)) return null;
  // La tache : un parcours de proche en proche, par les côtés et par les coins.
  const mask = new Uint8Array(w * h);
  const stack = [(sy - box.y0) * w + (sx - box.x0)];
  mask[stack[0]] = 1;
  while (stack.length > 0) {
    const c = stack.pop() as number;
    const cx = c % w;
    const cy = (c - cx) / w;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox;
        const ny = cy + oy;
        if ((ox === 0 && oy === 0) || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (mask[n] || !inside(nx + box.x0, ny + box.y0)) continue;
        mask[n] = 1;
        stack.push(n);
      }
    }
  }
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;

  // Les côtés qui bordent la tache, orientés en tournant autour de chaque cellule dans le sens des aiguilles.
  const W1 = w + 1;
  const from = new Map<number, number[]>();
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const a = ay * W1 + ax;
    const list = from.get(a);
    if (list) list.push(by * W1 + bx);
    else from.set(a, [by * W1 + bx]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) edge(x, y, x + 1, y);
      if (!at(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) edge(x, y + 1, x, y);
    }
  }

  // Chaque boucle ; la plus vaste est le bord extérieur. À un coin où deux cellules ne se touchent que par lui, on passe de l'une à l'autre.
  let best: Pt[] | null = null;
  let bestArea = 0;
  for (const start of [...from.keys()]) {
    while ((from.get(start)?.length ?? 0) > 0) {
      const ring: Pt[] = [];
      let a = start;
      let px = 0;
      let py = 0;
      let first = true;
      for (;;) {
        const outs = from.get(a);
        if (!outs || outs.length === 0) break;
        const ax = a % W1;
        const ay = (a - ax) / W1;
        let pick = 0;
        if (!first && outs.length > 1) {
          for (let k = 0; k < outs.length; k++) {
            const bx = outs[k] % W1;
            const by = (outs[k] - bx) / W1;
            if (px * (by - ay) - py * (bx - ax) < 0) pick = k;
          }
        }
        const b = outs.splice(pick, 1)[0];
        const bx = b % W1;
        const by = (b - bx) / W1;
        ring.push([ax + box.x0, ay + box.y0]);
        px = bx - ax;
        py = by - ay;
        first = false;
        a = b;
        if (a === start) break;
      }
      if (ring.length < 4) continue;
      let area = 0;
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i];
        const [x2, y2] = ring[(i + 1) % ring.length];
        area += x1 * y2 - x2 * y1;
      }
      if (Math.abs(area) > bestArea) {
        bestArea = Math.abs(area);
        best = ring;
      }
    }
  }
  if (!best) return null;
  best.push(best[0]);
  return best;
}

/** Distance d'un point à un segment. */
function gap(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Une ligne allégée : aucun point retiré ne s'en écarte de plus de `tolerance` (Douglas et Peucker). */
function thin(line: Pt[], tolerance: number): Pt[] {
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const todo: [number, number][] = [[0, line.length - 1]];
  while (todo.length > 0) {
    const [i, j] = todo.pop() as [number, number];
    let far = -1;
    let dist = tolerance;
    for (let k = i + 1; k < j; k++) {
      const d = gap(line[k], line[i], line[j]);
      if (d > dist) {
        dist = d;
        far = k;
      }
    }
    if (far > 0) {
      keep[far] = 1;
      todo.push([i, far], [far, j]);
    }
  }
  return line.filter((_, k) => keep[k] === 1);
}

/**
 * Un anneau fermé allégé jusqu'à tenir en `max` points : la tolérance part
 * d'une demi-cellule et double tant qu'il en reste trop.
 */
export function simplifyRing(ring: Pt[], max: number): Pt[] {
  if (ring.length <= max) return ring;
  // Le point le plus loin du premier coupe l'anneau en deux lignes, allégées chacune.
  let far = 1;
  let dist = 0;
  for (let k = 1; k < ring.length - 1; k++) {
    const d = Math.hypot(ring[k][0] - ring[0][0], ring[k][1] - ring[0][1]);
    if (d > dist) {
      dist = d;
      far = k;
    }
  }
  for (let tolerance = 0.5; ; tolerance *= 2) {
    const a = thin(ring.slice(0, far + 1), tolerance);
    const b = thin(ring.slice(far), tolerance);
    const out = [...a, ...b.slice(1)];
    if (out.length <= max || tolerance > 1e6) return out;
  }
}

/** Un anneau en coins de cellules, posé sur la carte : [lng, lat], arrondi au cent-millième de degré. */
export function ringLngLat(grid: DemGrid, ring: Pt[]): Pt[] {
  return ring.map(([x, y]) => {
    const [lng, lat] = tileFracToLngLat(grid.x0 + x / TILE, grid.y0 + y / TILE, grid.z);
    return [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
  });
}
