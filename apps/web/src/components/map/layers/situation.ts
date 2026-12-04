// ============================================================================
// components/map/layers/situation.ts — le pays vu de loin
//
// Sous le seuil des repères (`MARKERS_MIN_ZOOM`), le contour du Maroc à la
// couleur et à l'épaisseur du niveau d'alerte national, et un point par
// incident actif (`lib/map/situation.ts`). Au-delà du seuil, les repères
// opérationnels reprennent la main et ces couches s'effacent. Posées sous
// toutes les autres : un séisme ou une route se lisent par-dessus.
// Idempotent : `setupStyle` rejoue tout après un changement de fond.
// ============================================================================

import type maplibregl from "maplibre-gl";
import type { Incident } from "@/lib/types";
import { MAP_INK } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { OUTLINE_CASING, moroccoOutline, outlineStyle, situationDots, type AlertLevel } from "@/lib/map/situation";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function setupSituationLayers(map: maplibregl.Map): void {
  if (map.getSource("situation-pays")) return;
  map.addSource("situation-pays", { type: "geojson", data: moroccoOutline() });
  map.addSource("situation-incidents", { type: "geojson", data: VIDE });
  map.addLayer({
    id: "situation-pays-lisere",
    type: "line",
    source: "situation-pays",
    maxzoom: MARKERS_MIN_ZOOM,
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": OUTLINE_CASING.color, "line-opacity": OUTLINE_CASING.opacity, "line-width": outlineStyle(1).width + OUTLINE_CASING.extra },
  });
  map.addLayer({
    id: "situation-pays",
    type: "line",
    source: "situation-pays",
    maxzoom: MARKERS_MIN_ZOOM,
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": outlineStyle(1).color, "line-width": outlineStyle(1).width },
  });
  map.addLayer({
    id: "situation-incidents",
    type: "circle",
    source: "situation-incidents",
    maxzoom: MARKERS_MIN_ZOOM,
    paint: {
      "circle-radius": ["get", "r"],
      "circle-color": ["get", "color"],
      "circle-stroke-color": MAP_INK,
      "circle-stroke-width": 1,
    },
  });
}

/** Le contour suit le niveau d'alerte national. */
export function applySituationLevel(map: maplibregl.Map | null, level: AlertLevel): void {
  if (!map?.getLayer("situation-pays")) return;
  const { color, width } = outlineStyle(level);
  map.setPaintProperty("situation-pays", "line-color", color);
  map.setPaintProperty("situation-pays", "line-width", width);
  map.setPaintProperty("situation-pays-lisere", "line-width", width + OUTLINE_CASING.extra);
}

/** Les points des incidents actifs — aucun quand la couche des incidents est éteinte. */
export function applySituationIncidents(map: maplibregl.Map | null, incidents: readonly Incident[], on: boolean): void {
  const src = map?.getSource("situation-incidents") as maplibregl.GeoJSONSource | undefined;
  if (!src) return;
  src.setData(on ? situationDots(incidents) : VIDE);
}
