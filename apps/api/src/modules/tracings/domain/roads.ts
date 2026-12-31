// ============================================================================
// IRIS — ce qui barre une route (domaine pur, ADR 0073)
//
// Un convoi suit un itinéraire tracé. Un barrage fermé ou une zone interdite
// posés sur le morceau qui lui reste à faire l'arrêtent ; ce qu'il a dépassé ne
// le regarde plus. Les barrages et les zones « secours seulement » le laissent
// passer : un convoi inscrit dans IRIS sert l'opération.
// ============================================================================

import { kmBetween, type LngLat, type Tracing } from "@/modules/tracings/domain/tracings";

/** Un barrage est sur la route à moins de 150 m d'elle : c'est la finesse d'un point posé au doigt. */
const ON_ROAD_KM = 0.15;
const KM_PER_DEG = 111.32;

/** La route d'un itinéraire : celle qu'il suit, sinon ses points reliés. */
export function roadOf(t: Pick<Tracing, "kind" | "points" | "line">): LngLat[] {
  if (t.kind !== "route") return [];
  return t.line && t.line.length > 1 ? t.line : t.points;
}

/** Le point du segment le plus proche de `p` : sa part sur le segment, et sa distance en kilomètres. */
function nearest(p: LngLat, a: LngLat, b: LngLat): { share: number; km: number } {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const flat = (q: LngLat): LngLat => [(q[0] - p[0]) * k * KM_PER_DEG, (q[1] - p[1]) * KM_PER_DEG];
  const [ax, ay] = flat(a);
  const [bx, by] = flat(b);
  const len = (bx - ax) ** 2 + (by - ay) ** 2;
  const share = len === 0 ? 0 : Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / len));
  return { share, km: Math.hypot(ax + share * (bx - ax), ay + share * (by - ay)) };
}

/** Où `p` se projette sur la route : 2,4 se lit « entre le troisième et le quatrième point ». */
function spotOn(road: readonly LngLat[], p: LngLat): number {
  let best = { at: 0, km: Infinity };
  for (let i = 1; i < road.length; i++) {
    const { share, km } = nearest(p, road[i - 1], road[i]);
    if (km < best.km) best = { at: i - 1 + share, km };
  }
  return best.at;
}

function pointAt(road: readonly LngLat[], at: number): LngLat {
  const i = Math.min(Math.floor(at), road.length - 1);
  const next = road[i + 1];
  const t = at - i;
  return next && t > 0 ? [road[i][0] + (next[0] - road[i][0]) * t, road[i][1] + (next[1] - road[i][1]) * t] : road[i];
}

/**
 * Le morceau de route entre deux lieux, dans le sens du trajet. Un convoi qui
 * vient de loin rejoint l'itinéraire au plus près et le quitte au plus près de
 * sa destination. Vide quand il ne lui reste rien à parcourir dessus.
 */
export function stretchOf(road: readonly LngLat[], from: LngLat, to: LngLat): LngLat[] {
  if (road.length < 2) return [];
  const [a, b] = [spotOn(road, from), spotOn(road, to)];
  const [start, end] = a <= b ? [a, b] : [b, a];
  const out = [pointAt(road, start), ...road.filter((_, i) => i > start && i < end), pointAt(road, end)];
  if (kmBetween(out[0], out[out.length - 1]) < 0.01 && out.length === 2) return [];
  return a <= b ? out : out.reverse();
}

function inside(ring: readonly LngLat[], [x, y]: LngLat): boolean {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within;
  }
  return within;
}

const cross = (a: LngLat, b: LngLat, c: LngLat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function touch(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const [c1, c2, a1, b1] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)];
  return (c1 !== 0 || c2 !== 0) && c1 * c2 <= 0 && a1 * b1 <= 0;
}

/** Le barrage ou la zone est-il sur cette route ? */
export function cuts(t: Pick<Tracing, "kind" | "points" | "radiusM">, road: readonly LngLat[]): boolean {
  if (t.kind === "route" || road.length < 2) return false;
  const legs = road.slice(1).map((p, i) => [road[i], p] as const);
  const reach = t.kind === "roadblock" ? ON_ROAD_KM : t.radiusM ? t.radiusM / 1000 : undefined;
  if (reach !== undefined) return legs.some(([a, b]) => nearest(t.points[0], a, b).km <= reach);
  return road.some((p) => inside(t.points, p)) || legs.some(([a, b]) => t.points.some((q, i) => touch(a, b, q, t.points[(i + 1) % t.points.length])));
}

/** Arrête-t-il un convoi de secours sur cette route ? Un tracé levé n'arrête plus personne. */
export function stopsConvoy(t: Pick<Tracing, "kind" | "rule" | "state" | "points" | "radiusM">, road: readonly LngLat[]): boolean {
  return t.state !== "lifted" && (t.rule === "closed" || t.rule === "forbidden") && cuts(t, road);
}
