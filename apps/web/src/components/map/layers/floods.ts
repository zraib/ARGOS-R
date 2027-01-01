// ============================================================================
// components/map/layers/floods.ts — les crues sur la carte (ADR 0010, 0103)
//
// Quatre choses, quatre sources : les stations suivies (un point coloré par
// gravité, plus gros quand l'hypothèse part d'elle), les cartes d'inondation
// publiées pour la station choisie (polygones de Flood Hub), le point de
// départ du simulateur, et l'eau simulée — un CANEVAS posé entre les quatre
// coins du relief, sous les points pour que rien ne la cache, repeint à chaque
// pas de la lecture depuis les instantanés du calcul. Chaque cellule y porte
// la teinte du plus fort danger qu'elle a connu (`lib/flood/frames.ts`) :
// pleine tant que l'eau y est, en transparence quand elle s'est retirée.
// Idempotent : `setupStyle` rejoue tout après un changement de fond.
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import type { FloodGauge, FloodInundationMap, FloodPolygon } from "@/lib/types";
import { floodPalette } from "@/lib/flood/frames";
import type { FloodView } from "@/lib/flood/run";
import { FLOOD_MAP_COLOR, FLOOD_SEVERITY_COLOR, MAP_PAPER, SEED_COLOR } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import {
  SpreadRuntime,
  applySpreadSim,
  fitSpreadExtent,
  focusSpreadStart,
  playSpread,
  pointOffset,
  type SpreadLayerIds,
  type SpreadPlayback,
} from "@/components/map/layers/spread";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function setupFloodLayers(map: maplibregl.Map): void {
  if (map.getSource("flood-maps")) return;
  map.addSource("flood-maps", { type: "geojson", data: VIDE });
  map.addLayer({
    id: "flood-maps-fill",
    type: "fill",
    source: "flood-maps",
    paint: { "fill-color": ["match", ["get", "level"], "high", FLOOD_MAP_COLOR.high, "medium", FLOOD_MAP_COLOR.medium, FLOOD_MAP_COLOR.low], "fill-opacity": 0.35 },
  });
  map.addLayer({ id: "flood-maps-line", type: "line", source: "flood-maps", paint: { "line-color": FLOOD_MAP_COLOR.high, "line-width": 1, "line-opacity": 0.7 } });

  map.addSource("flood-gauges", { type: "geojson", data: VIDE });
  // Les stations se retirent vu de l'espace, comme les autres repères.
  map.addLayer({
    id: "flood-gauges-halo",
    type: "circle",
    source: "flood-gauges",
    minzoom: MARKERS_MIN_ZOOM,
    paint: {
      "circle-radius": ["case", ["boolean", ["get", "selected"], false], 16, 11],
      "circle-color": ["get", "color"],
      "circle-opacity": 0.25,
    },
  });
  map.addLayer({
    id: "flood-gauges-circle",
    type: "circle",
    source: "flood-gauges",
    minzoom: MARKERS_MIN_ZOOM,
    paint: {
      "circle-radius": ["case", ["boolean", ["get", "selected"], false], 8, 6],
      "circle-color": ["get", "color"],
      "circle-stroke-color": MAP_PAPER,
      "circle-stroke-width": 1.5,
    },
  });

  map.addSource("flood-seed", { type: "geojson", data: VIDE });
  map.addLayer({
    id: "flood-seed-circle",
    type: "circle",
    source: "flood-seed",
    paint: { "circle-radius": 7, "circle-color": SEED_COLOR.flood, "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 2 },
  });

  // Une jauge se clique : le curseur le dit — sauf quand la carte attend un
  // point de départ, où la croix reste.
  map.on("mouseenter", "flood-gauges-circle", () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "flood-gauges-circle", () => {
    map.getCanvas().style.cursor = useArgos.getState().floodArming ? "crosshair" : "";
  });
}

export function applyFloodGauges(map: maplibregl.Map | null, gauges: readonly FloodGauge[], on: boolean, selected: string | null): void {
  const src = map?.getSource("flood-gauges") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData({
    type: "FeatureCollection",
    features: on
      ? gauges.map((g) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: g.ll },
          properties: { gaugeId: g.gaugeId, color: FLOOD_SEVERITY_COLOR[g.severity], selected: g.gaugeId === selected },
        }))
      : [],
  });
}

export function applyFloodMaps(
  map: maplibregl.Map | null,
  polygons: readonly { level: FloodInundationMap["level"]; polygon: FloodPolygon }[],
  on: boolean,
): void {
  const src = map?.getSource("flood-maps") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData({
    type: "FeatureCollection",
    features: on ? polygons.map((p) => ({ type: "Feature", geometry: p.polygon.geometry, properties: { level: p.level } })) : [],
  });
}

export function applyFloodSeed(map: maplibregl.Map | null, seed: [number, number] | null): void {
  const src = map?.getSource("flood-seed") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData(seed ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: seed }, properties: {} }] } : VIDE);
  if (!seed) return;
  // Le point d'une fiche qu'on ouvre ou d'une station qu'on choisit : la carte y vient, de près.
  if (useArgos.getState().floodLook) {
    useArgos.setState({ floodLook: false });
    map.easeTo({ center: seed, zoom: Math.max(map.getZoom(), 11), duration: 900, offset: pointOffset(map) });
    return;
  }
  // Un point posé hors du champ (des coordonnées tapées) : la carte s'y recentre — sauf si elle est déjà en
  // route : ce second appel, au même point, couperait le mouvement qui l'y amène de près.
  if (!map.isMoving() && !map.getBounds().contains(seed)) map.easeTo({ center: seed, duration: 600, offset: pointOffset(map) });
}

// --- l'eau simulée : le socle commun des propagations, avec la palette du danger -----

export const FLOOD_IDS: SpreadLayerIds = { source: "flood-sim", layer: "flood-sim-raster", before: "flood-maps-fill" };

export class FloodRuntime extends SpreadRuntime {}

export function applyFloodSim(rt: FloodRuntime, map: maplibregl.Map | null, run: FloodView | null, progress: number, playing: boolean): void {
  // Une classe de danger ne s'interpole pas : entre deux images, la cellule garde celle de la dernière.
  applySpreadSim(rt, map, run, progress, playing, FLOOD_IDS, floodPalette, false);
}

const LECTURE: SpreadPlayback = {
  get: () => useArgos.getState().floodProgress,
  set: (p) => useArgos.setState({ floodProgress: p }),
  stop: () => useArgos.getState().setFloodPlaying(false),
};

export function playFlood(rt: FloodRuntime, map: maplibregl.Map | null, run: FloodView | null, playing: boolean): (() => void) | undefined {
  return playSpread(rt, map, run, playing, LECTURE, floodPalette, false);
}

export { focusSpreadStart as focusFloodStart, fitSpreadExtent as fitFloodExtent };
