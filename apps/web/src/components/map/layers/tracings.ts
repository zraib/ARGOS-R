// ============================================================================
// components/map/layers/tracings.ts — les périmètres, barrages et itinéraires
// de la conduite (ADR 0057) ; le dessin en cours est dans `draft.ts`
//
// Un périmètre est une zone teintée, un itinéraire un trait épais cerné de
// blanc, un barrage le panneau de la route. La couleur dit la consigne
// (`TRACING_COLOR`) ; le trait plein dit « en place », le tireté « prévu ».
// Un tracé levé quitte la carte. Les noms sont des repères HTML : le style de
// la carte n'a pas de serveur de glyphes ; `pinBoard.ts` les range.
// Idempotent : `setupStyle` rejoue tout après un changement de fond.
// ============================================================================

import maplibregl from "maplibre-gl";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { PIN_RANK, tracingColor, tracingPin } from "@/lib/map/markers";
import { MAP_PAPER } from "@/lib/map/palette";
import { framePadding, screenIsRtl } from "@/lib/map/vue";
import { drafting, type DraftHand } from "@/components/map/layers/draft";
import type { PinBoard } from "@/components/map/layers/pinBoard";
import { TRACING_LIMITS, anchorOf, boundsOf, draftShape, lineOf, movePoint, ringOf, type TracingDraft, type TracingView } from "@/lib/tracings";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
/** En deçà, les noms se marcheraient dessus : seuls la forme et les barrages restent. */
export const NAMES_MIN_ZOOM = 9;

/** Couleur du dessin en cours : hors de toute consigne, il n'en a pas encore. */
const DRAFT_COLOR = "#E879F9";

/** Pose les couches (appelée par setupStyle ; idempotente). */
export function setupTracingLayers(map: maplibregl.Map): void {
  if (map.getSource("tracings")) return;
  map.addSource("tracings", { type: "geojson", data: VIDE });
  const planned: maplibregl.ExpressionSpecification = ["==", ["get", "state"], "planned"];
  const sel: maplibregl.ExpressionSpecification = ["==", ["get", "sel"], 1];
  map.addLayer({
    id: "tracings-fill",
    type: "fill",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["==", "$type", "Polygon"],
    paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", sel, 0.26, planned, 0.07, 0.16] },
  });
  // Le cerne blanc détache le trait de l'imagerie comme du plan, et l'accorde aux repères.
  map.addLayer({
    id: "tracings-casing",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": MAP_PAPER, "line-opacity": 0.85, "line-width": ["+", ["get", "width"], ["case", sel, 5, 2.5]] },
  });
  map.addLayer({
    id: "tracings-line",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["!=", "state", "planned"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": ["+", ["get", "width"], ["case", sel, 1.5, 0]] },
  });
  map.addLayer({
    id: "tracings-line-planned",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["==", "state", "planned"],
    paint: { "line-color": ["get", "color"], "line-width": ["+", ["get", "width"], ["case", sel, 1.5, 0]], "line-dasharray": [2, 1.4] },
  });

  for (const id of ["tracings-fill", "tracings-line", "tracings-line-planned"]) {
    map.on("mouseenter", id, () => {
      if (!drafting()) map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", id, () => {
      if (!drafting()) map.getCanvas().style.cursor = "";
    });
  }
}

/** Les tracés prévus ou en place, et leurs noms. `name` : ce qu'un repère dit au lecteur d'écran et au survol. */
export function applyTracings(board: PinBoard, map: maplibregl.Map | null, tracings: readonly TracingView[], on: boolean, selected: string | null, name: (t: TracingView) => string): void {
  const src = map?.getSource("tracings") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  // Un tracé levé n'est plus sur la carte ; choisi dans la liste, il s'y revoit en gris, le temps de le lire.
  const shown = on ? tracings.filter((t) => t.state !== "lifted" || t.id === selected) : [];
  src.setData({
    type: "FeatureCollection",
    features: shown.flatMap((t): GeoJSON.Feature[] => {
      const properties = { id: t.id, color: tracingColor(t), state: t.state === "active" ? "active" : "planned", sel: t.id === selected ? 1 : 0, width: t.kind === "route" ? 4.5 : 2.5, area: t.areaKm2 ?? 0 };
      if (t.kind === "perimeter") return [{ type: "Feature", properties, geometry: { type: "Polygon", coordinates: [ringOf(t)] } }];
      if (t.kind === "route") return [{ type: "Feature", properties, geometry: { type: "LineString", coordinates: lineOf(t) } }];
      return [];
    }),
  });
  // Les barrages et les noms se rangent avec les autres repères : aucun ne recouvre une opération.
  board.sync(
    map,
    "traces",
    shown.map((t) => ({
      kind: "trace",
      id: t.id,
      ll: anchorOf(t),
      spec: tracingPin(t, t.id === selected),
      name: name(t),
      rank: t.kind === "roadblock" ? PIN_RANK.roadblock : PIN_RANK.zone,
      ...(t.kind === "roadblock" ? {} : { minZoom: NAMES_MIN_ZOOM }),
    })),
  );
}

/** Le dessin d'un tracé, tel que `draft.ts` le montre et le reprend. */
export function tracingHand(draft: TracingDraft, commit: DraftHand<TracingDraft>["commit"], names: DraftHand<TracingDraft>["names"]): DraftHand<TracingDraft> {
  return {
    draft,
    commit,
    names,
    look: (d) => {
      const shape = draftShape(d);
      const ring = ringOf(shape);
      const line = d.kind === "route" ? lineOf(shape) : d.kind === "perimeter" ? d.pts : [];
      return {
        pts: d.pts,
        color: DRAFT_COLOR,
        geometry: ring.length ? { type: "Polygon", coordinates: [ring] } : line.length > 1 ? { type: "LineString", coordinates: line } : null,
        ...(d.kind === "perimeter" && d.shape === "circle" ? { radiusM: d.radiusM } : d.kind === "roadblock" ? {} : { path: d.kind === "route" ? "open" : "closed" }),
      };
    },
    move: movePoint,
    resize: (d, m) => ({ ...d, radiusM: Math.min(TRACING_LIMITS.radiusMax, Math.max(TRACING_LIMITS.radiusMin, m)) }),
  };
}

/** Amène la carte sur un tracé : un barrage de près, le reste en entier. */
export function focusTracing(map: maplibregl.Map | null, t: TracingView): void {
  if (!map) return;
  if (t.kind === "roadblock") {
    map.flyTo({ center: anchorOf(t), zoom: Math.max(map.getZoom(), 12.5), duration: 1200 });
    return;
  }
  const [w, s, e, n] = boundsOf(t);
  // Au bureau, le panneau est au départ et la fiche du tracé à la fin : la forme se loge entre les deux.
  const large = map.getContainer().clientWidth >= 1024;
  const padding = framePadding(large ? { top: 80, bottom: 100, start: 440, end: 400 } : { top: 110, bottom: 60, start: 30, end: 30 }, screenIsRtl());
  map.fitBounds([[w, s], [e, n]], { padding, maxZoom: 14, duration: 1200 });
}
