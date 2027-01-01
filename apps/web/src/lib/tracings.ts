// ============================================================================
// IRIS — les périmètres, barrages et itinéraires de la carte (réponse 51, ADR 0057)
//
// Le serveur dit ce que chaque compte peut faire de chaque tracé (`may`). Ici,
// on calcule ce que la carte montre (contour, ligne), ce qu'un périmètre
// renferme, et les itinéraires qu'un barrage ou une zone interdite coupe.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { haversineKm, pathKm } from "@/lib/map/routing";
import { readSeed, type LngLat } from "@/lib/map/vue";

type Schemas = components["schemas"];
export type TracingView = Schemas["TracingView"];
export type TracingsBoardView = Schemas["TracingsBoardView"];
export type TracingKind = TracingView["kind"];
export type TracingRule = TracingView["rule"];
export type TracingState = TracingView["state"];
export type TracingAct = TracingView["may"][number];

export const TRACING_KINDS = ["perimeter", "roadblock", "route"] as const satisfies readonly TracingKind[];
/** Les consignes possibles, selon la sorte ; la première est proposée. */
export const RULES_OF: Record<TracingKind, readonly TracingRule[]> = {
  perimeter: ["forbidden", "rescue", "evacuate"],
  roadblock: ["closed", "rescue"],
  route: ["rescue", "evacuation", "detour"],
};
export const TRACING_LIMITS = { name: 80, note: 300, outline: 100, stops: 25, line: 4000, radiusMin: 20, radiusMax: 50_000 } as const;

/** Ce que tient une unité : on garde un périmètre ou un barrage, pas une route entière. */
export const heldByUnit = (kind: TracingKind) => kind !== "route";

// ---------------------------------------------------------------------------
// Le dessin en cours
// ---------------------------------------------------------------------------

/** Un tracé qu'on dessine sur la carte, ou dont on reprend la forme (`editing`). */
export interface TracingDraft {
  kind: TracingKind;
  /** Un périmètre se trace en cercle ou point par point. */
  shape: "circle" | "outline";
  pts: LngLat[];
  radiusM: number;
  /** La route suivie, quand le moteur d'itinéraires l'a donnée pour ces points. */
  line?: LngLat[];
  /** Le tracé repris ; absent, c'est un nouveau. */
  editing?: string;
  /** L'opération pour laquelle on trace, quand on vient de sa fiche. */
  incidentId?: string;
  /** Le nom proposé, quand on sait déjà ce qu'on trace (l'isolement d'une substance). */
  name?: string;
  /** Le croquis dont on part (ADR 0088) : il laisse la place au tracé enregistré. */
  sketch?: string;
}

export function newDraft(kind: TracingKind, incidentId?: string): TracingDraft {
  return { kind, shape: "circle", pts: [], radiusM: 500, ...(incidentId ? { incidentId } : {}) };
}

/** Le dessin d'un tracé existant, pour en reprendre la forme. */
export function draftOf(t: TracingView): TracingDraft {
  return {
    kind: t.kind,
    shape: t.radiusM ? "circle" : "outline",
    pts: t.points.map(toLngLat),
    radiusM: t.radiusM ?? 500,
    ...(t.line ? { line: t.line.map(toLngLat) } : {}),
    editing: t.id,
    incidentId: t.incidentId,
  };
}

const single = (d: Pick<TracingDraft, "kind" | "shape">) => d.kind === "roadblock" || (d.kind === "perimeter" && d.shape === "circle");

/** Un point posé : il remplace le centre ou le barrage, il s'ajoute à un contour ou à une route. */
export function addPoint(d: TracingDraft, ll: LngLat): TracingDraft {
  if (single(d)) return { ...d, pts: [ll], line: undefined };
  const max = d.kind === "route" ? TRACING_LIMITS.stops : TRACING_LIMITS.outline;
  return d.pts.length >= max ? d : { ...d, pts: [...d.pts, ll], line: undefined };
}

export const movePoint = (d: TracingDraft, i: number, ll: LngLat): TracingDraft => ({ ...d, pts: d.pts.map((p, k) => (k === i ? ll : p)), line: undefined });
export const removePoint = (d: TracingDraft, i: number): TracingDraft => ({ ...d, pts: d.pts.filter((_, k) => k !== i), line: undefined });

/** Cercle ou contour : le premier point reste, un contour n'a pas de centre à garder. */
export function reshape(d: TracingDraft, shape: TracingDraft["shape"]): TracingDraft {
  return shape === d.shape ? d : { ...d, shape, pts: shape === "circle" ? d.pts.slice(0, 1) : [], line: undefined };
}

/** Ce qui empêche encore d'enregistrer la forme ; `null`, elle est bonne. */
export function draftProblem(d: TracingDraft): "point" | "outline" | "route" | "crossing" | null {
  if (single(d)) return d.pts.length === 1 ? null : "point";
  if (d.kind === "route") return d.pts.length >= 2 ? null : "route";
  if (d.pts.length < 3) return "outline";
  return selfCrossing(d.pts) ? "crossing" : null;
}

/** La forme telle que l'API l'attend. */
export function shapeBody(d: TracingDraft): { points: LngLat[]; radiusM?: number; line?: LngLat[] } {
  const points = d.pts.map(([lng, lat]): LngLat => [round6(lng), round6(lat)]);
  if (d.kind === "perimeter" && d.shape === "circle") return { points, radiusM: Math.round(d.radiusM) };
  if (d.kind === "route" && d.line && d.line.length > 1) return { points, line: thin(d.line, TRACING_LIMITS.line).map(([lng, lat]): LngLat => [round6(lng), round6(lat)]) };
  return { points };
}

/** « 31.1701, -8.0823 », « 31,1701 ; -8,0823 » : la latitude puis la longitude, comme on les dicte. */
export function readPoint(raw: string): LngLat | null {
  const s = raw.trim();
  const parts = s.split(s.includes(";") ? /\s*;\s*/ : /,\s/.test(s) ? /\s*,\s+/ : /\s/.test(s) ? /\s+/ : ",");
  return parts.length === 2 ? readSeed(parts[0], parts[1]) : null;
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Une ligne trop fournie, ramenée à `max` points ; ses deux bouts restent. */
export function thin(line: readonly LngLat[], max: number): LngLat[] {
  if (line.length <= max) return [...line];
  const step = (line.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => line[Math.round(i * step)]);
}

// ---------------------------------------------------------------------------
// Géométrie
// ---------------------------------------------------------------------------

type Shaped = Pick<TracingView, "kind" | "points" | "radiusM" | "line">;
const toLngLat = (p: readonly number[]): LngLat => [p[0], p[1]];
const KM_PER_DEG = (Math.PI / 180) * 6371;

/** Le point à `km` du centre, dans la direction `bearing` (degrés depuis le nord). */
export function offset(center: LngLat, km: number, bearing: number): LngLat {
  const a = (bearing * Math.PI) / 180;
  const lat = center[1] + (km * Math.cos(a)) / KM_PER_DEG;
  return [center[0] + (km * Math.sin(a)) / (KM_PER_DEG * Math.cos((center[1] * Math.PI) / 180)), lat];
}

/** Un cercle, en contour fermé. */
export function circleRing(center: LngLat, radiusM: number, sides = 72): LngLat[] {
  const ring = Array.from({ length: sides }, (_, i) => offset(center, radiusM / 1000, (i * 360) / sides));
  return [...ring, ring[0]];
}

/** Le contour fermé d'un périmètre ; vide pour le reste. */
export function ringOf(t: Shaped): LngLat[] {
  if (t.kind !== "perimeter" || t.points.length === 0) return [];
  const pts = t.points.map(toLngLat);
  if (t.radiusM) return circleRing(pts[0], t.radiusM);
  return pts.length < 3 ? [] : [...pts, pts[0]];
}

/** La ligne d'un itinéraire : la route suivie, sinon ses points de passage. */
export function lineOf(t: Shaped): LngLat[] {
  return t.kind === "route" ? (t.line && t.line.length > 1 ? t.line : t.points).map(toLngLat) : [];
}

/** Où poser le nom : en haut d'un périmètre, au milieu d'un itinéraire, sur le barrage. */
export function anchorOf(t: Shaped): LngLat {
  if (t.kind === "perimeter") return ringOf(t).reduce((top, p) => (p[1] > top[1] ? p : top), toLngLat(t.points[0]));
  if (t.kind === "route") {
    const line = lineOf(t);
    return line[Math.floor(line.length / 2)] ?? toLngLat(t.points[0]);
  }
  return toLngLat(t.points[0]);
}

/** Le rectangle qui contient le tracé : [ouest, sud, est, nord]. */
export function boundsOf(t: Shaped): [number, number, number, number] {
  const pts = t.kind === "perimeter" ? ringOf(t) : t.kind === "route" ? lineOf(t) : t.points.map(toLngLat);
  const all = pts.length ? pts : t.points.map(toLngLat);
  const lng = all.map((p) => p[0]);
  const lat = all.map((p) => p[1]);
  return [Math.min(...lng), Math.min(...lat), Math.max(...lng), Math.max(...lat)];
}

/** Le point est-il dans le contour ? */
export function insideRing(ring: readonly LngLat[], [x, y]: LngLat): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Dans le périmètre ? Un cercle se mesure à son rayon, pas à son dessin. */
export function within(t: Shaped, ll: LngLat): boolean {
  if (t.kind !== "perimeter") return false;
  if (t.radiusM) return haversineKm(toLngLat(t.points[0]), ll) * 1000 <= t.radiusM;
  return insideRing(ringOf(t), ll);
}

function cross(a: LngLat, b: LngLat, c: LngLat): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsMeet(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}

/** Comme `segmentsMeet`, mais passer par un sommet compte ; deux segments alignés ne se coupent pas. */
function segmentsTouch(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const [c1, c2, a1, b1] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)];
  return (c1 !== 0 || c2 !== 0) && c1 * c2 <= 0 && a1 * b1 <= 0;
}

/** Un contour dont deux côtés se coupent ne dit plus ce qui est dedans. */
export function selfCrossing(pts: readonly LngLat[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (segmentsMeet(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** La distance d'un point à un segment, en kilomètres (à l'échelle d'une opération). */
export function kmToSegment(p: LngLat, a: LngLat, b: LngLat): number {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const flat = (q: LngLat): LngLat => [(q[0] - p[0]) * k * KM_PER_DEG, (q[1] - p[1]) * KM_PER_DEG];
  const [ax, ay] = flat(a);
  const [bx, by] = flat(b);
  const len = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = len === 0 ? 0 : Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / len));
  return Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
}

/** Un barrage est sur la route à moins de 150 m d'elle : c'est la finesse d'un point posé au doigt. */
const ON_ROAD_KM = 0.15;

/** Le barrage ou la zone coupe-t-il cette ligne ? */
export function cuts(t: Shaped, line: readonly LngLat[]): boolean {
  if (t.kind === "route" || line.length < 2) return false;
  if (t.kind === "roadblock") {
    const at = toLngLat(t.points[0]);
    return line.some((p, i) => i > 0 && kmToSegment(at, line[i - 1], p) <= ON_ROAD_KM);
  }
  if (t.radiusM) {
    const [at, km] = [toLngLat(t.points[0]), t.radiusM / 1000];
    return line.some((p, i) => i > 0 && kmToSegment(at, line[i - 1], p) <= km);
  }
  if (line.some((p) => within(t, p))) return true;
  const ring = ringOf(t);
  return line.some((p, i) => i > 0 && ring.some((q, j) => j > 0 && segmentsTouch(line[i - 1], p, ring[j - 1], q)));
}

/** Ce qui barre un itinéraire à ceux qui doivent l'emprunter : les secours passent là où la population ne passe pas. */
const STOPS: Record<Extract<TracingRule, "rescue" | "evacuation" | "detour">, readonly TracingRule[]> = {
  rescue: ["closed", "forbidden"],
  evacuation: ["closed", "forbidden", "rescue"],
  detour: ["closed", "forbidden", "rescue", "evacuate"],
};

/** Les barrages et les zones, prévus ou en place, qui coupent cet itinéraire. */
export function obstaclesOf(route: Shaped & Pick<TracingView, "rule"> & { id?: string }, all: readonly TracingView[]): TracingView[] {
  if (route.kind !== "route") return [];
  const stops = STOPS[route.rule as keyof typeof STOPS] ?? [];
  const line = lineOf(route);
  return all.filter((t) => t.id !== route.id && t.state !== "lifted" && stops.includes(t.rule) && cuts(t, line));
}

/** Les itinéraires que ce barrage ou cette zone coupe. */
export function routesCutBy(t: TracingView, all: readonly TracingView[]): TracingView[] {
  return t.kind === "route" || t.state === "lifted" ? [] : all.filter((r) => r.kind === "route" && r.state !== "lifted" && obstaclesOf(r, [t]).length > 0);
}

// ---------------------------------------------------------------------------
// Ce que l'écran range
// ---------------------------------------------------------------------------

const RANK: Record<TracingState, number> = { active: 0, planned: 1, lifted: 2 };

/** En place d'abord, puis prévus, puis levés ; le plus récent en tête. */
export function sortTracings(list: readonly TracingView[]): TracingView[] {
  return [...list].sort((a, b) => RANK[a.state] - RANK[b.state] || lastStep(b).at.localeCompare(lastStep(a).at));
}

export function lastStep(t: Pick<TracingView, "steps">): TracingView["steps"][number] {
  return t.steps[t.steps.length - 1];
}

/** Les tracés d'une opération encore debout : prévus ou en place. */
export function standingOf(board: TracingsBoardView | null, incidentId: string): TracingView[] {
  return sortTracings((board?.tracings ?? []).filter((t) => t.incidentId === incidentId && t.state !== "lifted"));
}

/** Les tracés rangés par opération, l'opération du tracé le plus récent en tête. */
export function byOperation(list: readonly TracingView[]): { incidentId: string; tracings: TracingView[] }[] {
  const groups = new Map<string, TracingView[]>();
  for (const t of list) groups.set(t.incidentId, [...(groups.get(t.incidentId) ?? []), t]);
  return [...groups].map(([incidentId, tracings]) => ({ incidentId, tracings: sortTracings(tracings) }));
}

/** La mesure d'un dessin : la surface d'un périmètre, la longueur d'un itinéraire. */
export function draftMeasure(d: TracingDraft): { km?: number; areaKm2?: number } {
  if (draftProblem(d)) return {};
  if (d.kind === "route") return { km: pathKm(d.line ?? d.pts) };
  if (d.kind === "perimeter") return { areaKm2: d.shape === "circle" ? Math.PI * (d.radiusM / 1000) ** 2 : ringAreaKm2(d.pts) };
  return {};
}

/** La surface d'un contour ouvert, à l'échelle d'une opération. */
export function ringAreaKm2(pts: readonly LngLat[]): number {
  const mid = pts.reduce((s, p) => s + p[1], 0) / Math.max(1, pts.length);
  const k = Math.cos((mid * Math.PI) / 180) * KM_PER_DEG * KM_PER_DEG;
  const twice = pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  return (Math.abs(twice) / 2) * k;
}

/** Le dessin, sous la forme d'un tracé : la carte le montre avec les mêmes règles. */
export function draftShape(d: TracingDraft): Shaped {
  return { kind: d.kind, points: d.pts, ...(d.kind === "perimeter" && d.shape === "circle" ? { radiusM: d.radiusM } : {}), ...(d.line ? { line: d.line } : {}) };
}
