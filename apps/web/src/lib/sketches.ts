// ============================================================================
// lib/sketches.ts — les croquis de la carte (ADR 0088)
//
// Un croquis montre ou prépare, sans consigne : n'importe qui lit la carte en
// dessine un, et choisit qui le lit. Ici, le dessin en cours (poser, glisser,
// main levée), sa mesure, et ce qu'il devient si l'on en fait un tracé
// officiel. Calculs PURS ; la carte est dans `layers/sketches.ts`.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { haversineKm, pathKm } from "@/lib/map/routing";
import type { LngLat } from "@/lib/map/vue";
import { TRACING_LIMITS, circleRing, newDraft, offset, ringAreaKm2, thin, type TracingDraft, type TracingKind } from "@/lib/tracings";

type Schemas = components["schemas"];
export type SketchView = Schemas["SketchView"];
export type SketchesBoardView = Schemas["SketchesBoardView"];
export type SketchKind = SketchView["kind"];
export type SketchColor = SketchView["color"];
export type SketchAudience = SketchView["audience"];

/** Ce que propose la palette ; « main levée » est un trait tiré d'un geste. */
export const SKETCH_TOOLS = ["point", "text", "arrow", "line", "free", "zone", "circle"] as const;
export type SketchTool = (typeof SKETCH_TOOLS)[number];
export const SKETCH_COLORS = ["blue", "red", "orange", "green", "violet", "black"] as const satisfies readonly SketchColor[];
export const SKETCH_AUDIENCES = ["me", "side", "all"] as const satisfies readonly SketchAudience[];
export const SKETCH_LIMITS = { label: 80, note: 300, points: 400, radiusMin: 20, radiusMax: 200_000 } as const;

export interface SketchDraft {
  kind: SketchKind;
  /** Tiré d'un geste : la carte ne se déplace plus sous le doigt tant qu'il n'est pas fini. */
  free?: boolean;
  pts: LngLat[];
  radiusM: number;
  label: string;
  note: string;
  color: SketchColor;
  audience: SketchAudience;
  /** Vide, il ne concerne aucune opération. */
  incidentId: string;
  /** Le croquis repris ; absent, c'est un nouveau. */
  editing?: string;
}

/** Ce qu'on garde d'un croquis à l'autre : on en dessine rarement un seul. */
export type SketchHabits = Pick<SketchDraft, "color" | "audience" | "incidentId">;

export const newSketch = (tool: SketchTool, habits: SketchHabits): SketchDraft => ({
  kind: tool === "free" ? "line" : tool,
  ...(tool === "free" ? { free: true } : {}),
  pts: [],
  radiusM: 500,
  label: "",
  note: "",
  ...habits,
});

/** Un trait tiré d'un geste, ou repris avec trop de points pour autant de poignées. */
export const isStroke = (d: Pick<SketchDraft, "free" | "pts">): boolean => d.free === true || d.pts.length > 40;

const toLngLat = (p: readonly number[]): LngLat => [p[0], p[1]];

export const sketchDraftOf = (s: SketchView): SketchDraft => ({
  kind: s.kind,
  pts: s.points.map(toLngLat),
  radiusM: s.radiusM ?? 500,
  label: s.label,
  note: s.note ?? "",
  color: s.color,
  audience: s.audience,
  incidentId: s.incidentId ?? "",
  editing: s.id,
});

const single = (kind: SketchKind) => kind === "point" || kind === "text" || kind === "circle";
const FEWEST: Record<SketchKind, number> = { point: 1, text: 1, circle: 1, line: 2, arrow: 2, zone: 3 };

/** Un point posé. Le premier rayon d'un cercle suit la vue : `viewM`, la largeur de la carte en mètres. */
export function addSketchPoint(d: SketchDraft, ll: LngLat, viewM: number): SketchDraft {
  if (d.kind === "circle") return { ...d, pts: [ll], ...(d.pts.length === 0 ? { radiusM: niceRadius(viewM / 10) } : {}) };
  if (single(d.kind)) return { ...d, pts: [ll] };
  return d.pts.length >= SKETCH_LIMITS.points ? d : { ...d, pts: [...d.pts, ll] };
}
export const moveSketchPoint = (d: SketchDraft, i: number, ll: LngLat): SketchDraft => ({ ...d, pts: d.pts.map((p, k) => (k === i ? ll : p)) });
export const removeSketchPoint = (d: SketchDraft, i: number): SketchDraft => ({ ...d, pts: d.pts.filter((_, k) => k !== i) });
export const withRadius = (d: SketchDraft, m: number): SketchDraft => ({ ...d, radiusM: Math.min(SKETCH_LIMITS.radiusMax, Math.max(SKETCH_LIMITS.radiusMin, Math.round(m))) });

/** 1, 2 ou 5 fois une puissance de dix : un rayon qui se dit à la radio. */
export function niceRadius(m: number): number {
  const ten = 10 ** Math.floor(Math.log10(Math.max(1, m)));
  const r = ten * ([5, 2, 1].find((k) => k * ten <= m) ?? 1);
  return Math.min(SKETCH_LIMITS.radiusMax, Math.max(SKETCH_LIMITS.radiusMin, r));
}

/** Ce qui manque encore pour enregistrer ; `null`, rien. */
export function sketchProblem(d: SketchDraft): "shape" | "text" | null {
  if (d.pts.length < FEWEST[d.kind]) return "shape";
  return d.kind === "text" && !d.label.trim() ? "text" : null;
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Le croquis tel que l'API l'attend. */
export const sketchBody = (d: SketchDraft) => ({
  label: d.label.trim(),
  note: d.note.trim(),
  color: d.color,
  audience: d.audience,
  incidentId: d.incidentId,
  points: d.pts.map(([lng, lat]): LngLat => [round6(lng), round6(lat)]),
  ...(d.kind === "circle" ? { radiusM: d.radiusM } : {}),
});

/** Douglas-Peucker en pixels d'écran : un geste rend des centaines de points, une dizaine suffit à le dire. */
export function simplify<T extends { x: number; y: number }>(pts: readonly T[], tolerance: number): T[] {
  if (pts.length < 3) return [...pts];
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = len === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(pts.slice(at), tolerance)];
}

/** Un geste, ramené à ce que l'API garde : un écart de deux pixels ne se voit pas, et le trait tient toujours dans la limite. */
export function strokePoints<T extends { x: number; y: number }>(stroke: readonly T[]): T[] {
  for (let tolerance = 1.5; ; tolerance *= 2) {
    const pts = simplify(stroke, tolerance);
    if (pts.length <= SKETCH_LIMITS.points) return pts.length === 2 && Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) < 8 ? [] : pts;
  }
}

// ---------------------------------------------------------------------------
// Ce que la carte montre
// ---------------------------------------------------------------------------

export type SketchShape = Pick<SketchView, "kind" | "points" | "radiusM">;

/** La forme d'un croquis ; `null` pour un point ou un texte, qui sont des repères. */
export function sketchGeometry(s: SketchShape): GeoJSON.Geometry | null {
  const pts = s.points.map(toLngLat);
  if (s.kind === "circle") return pts[0] && s.radiusM ? { type: "Polygon", coordinates: [circleRing(pts[0], s.radiusM)] } : null;
  if (s.kind === "zone") return pts.length > 2 ? { type: "Polygon", coordinates: [[...pts, pts[0]]] } : pts.length === 2 ? { type: "LineString", coordinates: pts } : null;
  return !single(s.kind) && pts.length > 1 ? { type: "LineString", coordinates: pts } : null;
}

/** Où va le nom : en haut d'une zone, au départ d'une flèche (sa pointe montre), au milieu d'un trait, sur le point. */
export function sketchAnchor(s: SketchShape): LngLat {
  const pts = s.points.map(toLngLat);
  if (s.kind === "circle") return offset(pts[0], (s.radiusM ?? 0) / 1000, 0);
  if (s.kind === "zone") return pts.reduce((top, p) => (p[1] > top[1] ? p : top), pts[0]);
  return s.kind === "line" ? pts[Math.floor(pts.length / 2)] : pts[0];
}

/** La pointe d'une flèche et son cap, en degrés. Le cap suit la fin du trait, pas son dernier frémissement. */
export function arrowHead(s: SketchShape): { ll: LngLat; bearing: number } | null {
  if (s.kind !== "arrow" || s.points.length < 2) return null;
  const pts = s.points.map(toLngLat);
  const tip = pts[pts.length - 1];
  const reach = pathKm(pts) * 0.06;
  let from = pts[pts.length - 2];
  for (let i = pts.length - 2; i >= 0 && haversineKm(from, tip) < reach; i--) from = pts[i];
  const k = Math.cos((tip[1] * Math.PI) / 180);
  return { ll: tip, bearing: (Math.atan2((tip[0] - from[0]) * k, tip[1] - from[1]) * 180) / Math.PI };
}

/** La longueur d'un trait, la surface d'une zone. */
export function sketchMeasure(s: SketchShape): { km?: number; areaKm2?: number } {
  const pts = s.points.map(toLngLat);
  if (s.kind === "circle") return s.radiusM && pts.length ? { areaKm2: Math.PI * (s.radiusM / 1000) ** 2 } : {};
  if (s.kind === "zone") return pts.length > 2 ? { areaKm2: ringAreaKm2(pts) } : {};
  return !single(s.kind) && pts.length > 1 ? { km: pathKm(pts) } : {};
}

export const shapeOfDraft = (d: SketchDraft): SketchShape => ({ kind: d.kind, points: d.pts, ...(d.kind === "circle" ? { radiusM: d.radiusM } : {}) });

/** Ce que ce croquis devient en tracé officiel ; un texte n'en devient aucun. */
export const OFFICIAL_KIND: Record<SketchKind, TracingKind | null> = { zone: "perimeter", circle: "perimeter", line: "route", arrow: "route", point: "roadblock", text: null };

export function officialDraft(s: SketchView): TracingDraft | null {
  const kind = OFFICIAL_KIND[s.kind];
  if (!kind) return null;
  const pts = s.points.map(toLngLat);
  const base = { ...newDraft(kind, s.incidentId), ...(s.label ? { name: s.label } : {}), sketch: s.id };
  if (s.kind === "circle") return { ...base, pts, radiusM: Math.min(TRACING_LIMITS.radiusMax, s.radiusM ?? base.radiusM) };
  if (s.kind === "zone") return { ...base, shape: "outline", pts: thin(pts, TRACING_LIMITS.outline) };
  return { ...base, pts: kind === "route" ? thin(pts, TRACING_LIMITS.stops) : pts };
}
