// ============================================================================
// components/map/layers/fire.ts — le feu de forêt simulé sur la carte
//
// Le point d'allumage (un point orange) et le front — un canevas peint depuis
// les instantanés de la course par le socle commun (`layers/spread.ts`), avec
// la palette du feu (`lib/fire/palette.ts`) : ce qui a brûlé prend la teinte de
// la flamme qui l'a parcouru, en transparence ; le front porte la même teinte,
// pleine. Idempotent : `setupStyle` rejoue tout après un changement de fond.
// ============================================================================

import type maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import type { FireRun } from "@/lib/fire/run";
import { firePalette } from "@/lib/fire/palette";
import { MAP_PAPER, SEED_COLOR } from "@/lib/map/palette";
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

export const FIRE_IDS: SpreadLayerIds = { source: "fire-sim", layer: "fire-sim-raster", before: "flood-maps-fill" };

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function setupFireLayers(map: maplibregl.Map): void {
  if (map.getSource("fire-seed")) return;
  map.addSource("fire-seed", { type: "geojson", data: VIDE });
  map.addLayer({
    id: "fire-seed-circle",
    type: "circle",
    source: "fire-seed",
    paint: { "circle-radius": 7, "circle-color": SEED_COLOR.fire, "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 2 },
  });
}

export function applyFireSeed(map: maplibregl.Map | null, seed: [number, number] | null): void {
  const src = map?.getSource("fire-seed") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData(seed ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: seed }, properties: {} }] } : VIDE);
  if (!seed) return;
  // Le point d'une fiche qu'on ouvre : la carte y vient, de près.
  if (useArgos.getState().fireLook) {
    useArgos.setState({ fireLook: false });
    map.easeTo({ center: seed, zoom: Math.max(map.getZoom(), 11), duration: 900, offset: pointOffset(map) });
    return;
  }
  // Un point posé hors du champ (des coordonnées tapées) : la carte s'y recentre — sauf si elle est déjà en
  // route : ce second appel, au même point, couperait le mouvement qui l'y amène de près.
  if (!map.isMoving() && !map.getBounds().contains(seed)) map.easeTo({ center: seed, duration: 600, offset: pointOffset(map) });
}

export class FireRuntime extends SpreadRuntime {}

export function applyFireSim(rt: FireRuntime, map: maplibregl.Map | null, run: FireRun | null, progress: number, playing: boolean): void {
  applySpreadSim(rt, map, run, progress, playing, FIRE_IDS, firePalette, false);
}

const LECTURE: SpreadPlayback = {
  get: () => useArgos.getState().fireProgress,
  set: (p) => useArgos.setState({ fireProgress: p }),
  stop: () => useArgos.getState().setFirePlaying(false),
};

export function playFire(rt: FireRuntime, map: maplibregl.Map | null, run: FireRun | null, playing: boolean): (() => void) | undefined {
  return playSpread(rt, map, run, playing, LECTURE, firePalette, false);
}

export { focusSpreadStart as focusFireStart, fitSpreadExtent as fitFireExtent };
