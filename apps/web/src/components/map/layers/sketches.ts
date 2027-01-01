// ============================================================================
// components/map/layers/sketches.ts — les croquis de la carte (ADR 0088)
//
// Un croquis ne se confond pas avec un tracé de la conduite : sa zone est un
// pointillé léger, sans cerne, et rien ne barre la route. Traits et flèches
// sont pleins. Les noms et les points sont des repères (`pinBoard.ts`).
// ============================================================================

import maplibregl from "maplibre-gl";
import { drafting, type DraftHand } from "@/components/map/layers/draft";
import type { PinBoard } from "@/components/map/layers/pinBoard";
import { NAMES_MIN_ZOOM } from "@/components/map/layers/tracings";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { PIN_RANK, sketchPin } from "@/lib/map/markers";
import { MAP_PAPER, SKETCH_COLOR } from "@/lib/map/palette";
import { screenIsRtl, framePadding, type LngLat } from "@/lib/map/vue";
import { SKETCH_COLORS, arrowHead, isStroke, moveSketchPoint, shapeOfDraft, sketchAnchor, sketchGeometry, sketchMeasure, withRadius, type SketchDraft, type SketchView } from "@/lib/sketches";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const HITS = ["croquis-line", "croquis-dots"] as const;

/** Une pointe de flèche, dessinée une fois par couleur : le style de la carte n'a pas d'images. */
function arrowImage(color: string): ImageData | null {
  const size = 44;
  const ctx = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
  if (!ctx) return null;
  ctx.beginPath();
  ctx.moveTo(size / 2, 4);
  ctx.lineTo(size - 8, size - 8);
  ctx.lineTo(size / 2, size - 15);
  ctx.lineTo(8, size - 8);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = MAP_PAPER;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

export function setupSketchLayers(map: maplibregl.Map): void {
  for (const c of SKETCH_COLORS) {
    const image = map.hasImage(`fleche-${c}`) ? null : arrowImage(SKETCH_COLOR[c]);
    if (image) map.addImage(`fleche-${c}`, image, { pixelRatio: 2 });
  }
  if (map.getSource("croquis")) return;
  map.addSource("croquis", { type: "geojson", data: VIDE });
  const color: maplibregl.ExpressionSpecification = ["get", "color"];
  const sel: maplibregl.ExpressionSpecification = ["==", ["get", "sel"], 1];
  const common = { source: "croquis", minzoom: MARKERS_MIN_ZOOM } as const;
  const round = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer({ id: "croquis-fill", type: "fill", ...common, filter: ["==", "$type", "Polygon"], paint: { "fill-color": color, "fill-opacity": ["case", sel, 0.22, 0.1] } });
  map.addLayer({ id: "croquis-casing", type: "line", ...common, filter: ["==", "$type", "LineString"], layout: round, paint: { "line-color": MAP_PAPER, "line-opacity": 0.85, "line-width": ["case", sel, 9, 6.5] } });
  map.addLayer({ id: "croquis-line", type: "line", ...common, filter: ["==", "$type", "LineString"], layout: round, paint: { "line-color": color, "line-width": ["case", sel, 5, 3.5] } });
  map.addLayer({ id: "croquis-dots", type: "line", ...common, filter: ["==", "$type", "Polygon"], layout: round, paint: { "line-color": color, "line-width": ["case", sel, 3.5, 2.5], "line-dasharray": [0.1, 2] } });
  map.addLayer({
    id: "croquis-pointe",
    type: "symbol",
    ...common,
    filter: ["==", "$type", "Point"],
    layout: { "icon-image": ["concat", "fleche-", ["get", "tint"]], "icon-rotate": ["get", "bearing"], "icon-anchor": "top", "icon-offset": [0, -5], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true },
  });
  for (const id of [...HITS, "croquis-fill"]) {
    map.on("mouseenter", id, () => {
      if (!drafting()) map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", id, () => {
      if (!drafting()) map.getCanvas().style.cursor = "";
    });
  }
}

const LINES = ["tracings-line", "tracings-line-planned", ...HITS];
const ZONES = ["tracings-fill", "croquis-fill"];

/**
 * Le tracé ou le croquis sous le clic : un trait d'abord, puis la plus petite
 * zone qui contient le point. Une zone dessinée dans un périmètre se choisit
 * donc, comme un périmètre dans une zone.
 */
export function drawnAt(map: maplibregl.Map, point: maplibregl.PointLike): { kind: "trace" | "sketch"; id: string } | null {
  const known = (ids: readonly string[]) => ids.filter((id) => map.getLayer(id));
  const { x, y } = maplibregl.Point.convert(point);
  const line = map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: known(LINES) })[0];
  const hit = line ?? map.queryRenderedFeatures([x, y], { layers: known(ZONES) }).sort((p, q) => Number(p.properties.area) - Number(q.properties.area))[0];
  const id: unknown = hit?.properties.id;
  return typeof id === "string" ? { kind: hit.source === "croquis" ? "sketch" : "trace", id } : null;
}

/** Le croquis en cours, tel que `draft.ts` le montre et le reprend. */
export function sketchHand(draft: SketchDraft, commit: DraftHand<SketchDraft>["commit"], names: DraftHand<SketchDraft>["names"]): DraftHand<SketchDraft> {
  return {
    draft,
    commit,
    names,
    look: (d) => {
      const shape = shapeOfDraft(d);
      const head = arrowHead(shape);
      const numbered = d.kind === "line" || d.kind === "arrow" || d.kind === "zone";
      return {
        pts: d.pts,
        color: SKETCH_COLOR[d.color],
        geometry: sketchGeometry(shape),
        ...(d.kind === "circle" ? { radiusM: d.radiusM } : {}),
        ...(numbered && !d.free ? { path: d.kind === "zone" ? ("closed" as const) : ("open" as const) } : {}),
        ...(head ? { head: { ...head, icon: `fleche-${d.color}` } } : {}),
        ...(d.kind === "point" || d.kind === "text" ? { text: d.label } : {}),
        // Un trait de cent points ne se reprend pas poignée par poignée : on le recommence.
        bare: isStroke(d),
      };
    },
    move: moveSketchPoint,
    resize: withRadius,
  };
}

/** Les croquis lus, leurs points et leurs noms. `hidden` : celui qu'on reprend, dessiné ailleurs. */
export function applySketches(board: PinBoard, map: maplibregl.Map | null, sketches: readonly SketchView[], on: boolean, selected: string | null, hidden: string | undefined, name: (s: SketchView) => string): void {
  const src = map?.getSource("croquis") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  const shown = on ? sketches.filter((s) => s.id !== hidden) : [];
  src.setData({
    type: "FeatureCollection",
    features: shown.flatMap((s): GeoJSON.Feature[] => {
      const geometry = sketchGeometry(s);
      if (!geometry) return [];
      const properties = { id: s.id, color: SKETCH_COLOR[s.color], tint: s.color, sel: s.id === selected ? 1 : 0, area: sketchMeasure(s).areaKm2 ?? 0 };
      const head = arrowHead(s);
      return [{ type: "Feature", properties, geometry }, ...(head ? [{ type: "Feature" as const, properties: { ...properties, bearing: head.bearing }, geometry: { type: "Point" as const, coordinates: head.ll } }] : [])];
    }),
  });
  board.sync(
    map,
    "croquis",
    shown
      .filter((s) => s.label || s.kind === "point")
      .map((s) => ({
        kind: "sketch",
        id: s.id,
        ll: sketchAnchor(s),
        spec: sketchPin(s, s.id === selected),
        name: name(s),
        rank: s.kind === "point" ? PIN_RANK.sketch : PIN_RANK.zone,
        // Un point se cherche de plus loin ; un texte, vu du pays, recouvrirait les opérations.
        minZoom: s.kind === "point" ? MARKERS_MIN_ZOOM : NAMES_MIN_ZOOM,
      })),
  );
}

function boundsOfSketch(s: SketchView): [number, number, number, number] {
  const g = sketchGeometry(s);
  const pts: LngLat[] = g?.type === "Polygon" ? (g.coordinates[0] as LngLat[]) : s.points.map((p): LngLat => [p[0], p[1]]);
  const lng = pts.map((p) => p[0]);
  const lat = pts.map((p) => p[1]);
  return [Math.min(...lng), Math.min(...lat), Math.max(...lng), Math.max(...lat)];
}

/** Amène la carte sur un croquis : un point de près, le reste en entier. */
export function focusSketch(map: maplibregl.Map | null, s: SketchView): void {
  if (!map) return;
  const [w, so, e, n] = boundsOfSketch(s);
  const large = map.getContainer().clientWidth >= 1024;
  const padding = framePadding(large ? { top: 80, bottom: 110, start: 440, end: 90 } : { top: 110, bottom: Math.round(map.getContainer().clientHeight * 0.5), start: 30, end: 30 }, screenIsRtl());
  map.fitBounds([[w, so], [e, n]], { padding, maxZoom: 13, duration: 1200 });
}
