// ============================================================================
// IRIS — projection de la carte des sites d'un tableau de bord (pur)
//
// Un croquis, pas la carte opérationnelle : le contour du pays et des points,
// projetés à plat autour de la latitude du milieu. À l'échelle d'un pays,
// l'erreur est plus petite qu'une pastille.
// ============================================================================

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export type LngLat = readonly [number, number];

/** L'emprise de ces points, élargie de `pad` (part de son côté) et d'au moins `minSpan` degrés. */
export function boundsOf(points: readonly LngLat[], pad = 0.15, minSpan = 0.8): Bounds | null {
  if (points.length === 0) return null;
  const lng = points.map((p) => p[0]);
  const lat = points.map((p) => p[1]);
  const side = (lo: number, hi: number): [number, number] => {
    const span = Math.max(minSpan, (hi - lo) * (1 + 2 * pad));
    const mid = (lo + hi) / 2;
    return [mid - span / 2, mid + span / 2];
  };
  const [west, east] = side(Math.min(...lng), Math.max(...lng));
  const [south, north] = side(Math.min(...lat), Math.max(...lat));
  return { west, south, east, north };
}

/** Cadre `b` dans `w × h` pixels sans déformer : rend la projection d'un point, et le degré en pixels. */
export function projector(b: Bounds, w: number, h: number): { at: (p: LngLat) => { x: number; y: number }; pxPerDeg: number } {
  const k = Math.cos((((b.south + b.north) / 2) * Math.PI) / 180);
  const pxPerDeg = Math.min(w / ((b.east - b.west) * k), h / (b.north - b.south));
  const cx = (b.west + b.east) / 2;
  const cy = (b.south + b.north) / 2;
  return { at: ([lng, lat]) => ({ x: w / 2 + (lng - cx) * k * pxPerDeg, y: h / 2 - (lat - cy) * pxPerDeg }), pxPerDeg };
}

/** Rayon d'une bulle dont l'AIRE suit la valeur. */
export function bubbleRadius(value: number, max: number, rMin: number, rMax: number): number {
  if (!(max > 0) || !(value > 0)) return rMin;
  return Math.max(rMin, rMax * Math.sqrt(Math.min(1, value / max)));
}
