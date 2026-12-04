// ============================================================================
// components/map/parts/surface.ts — la Terre ou l'espace, sous un pixel
//
// `surfaceLngLat` (`lib/map/globe.ts`) pose la question ; la carte vivante y
// répond ici. « Sur la planète » se lit sur le transform de MapLibre — le même
// test que ses propres gestes (`isPointOnMapSurface`) : sur le globe, un rayon
// lancé depuis la caméra touche-t-il la sphère ? Le relief n'y entre pas ; il
// n'entre que dans le point rendu, que `unproject` lit sur le terrain posé.
// ============================================================================

import maplibregl from "maplibre-gl";
import { surfaceLngLat, type LngLat, type SurfaceProbe } from "@/lib/map/globe";

function sonde(map: maplibregl.Map): SurfaceProbe {
  return {
    onPlanet: (x, y) => map.transform.isPointOnMapSurface(new maplibregl.Point(x, y)),
    unproject: (p) => map.unproject(p),
  };
}

/** Le point de la Terre sous le pixel (px CSS du canevas), `null` dans l'espace. */
export function lngLatOnPlanet(map: maplibregl.Map, x: number, y: number): LngLat | null {
  return surfaceLngLat(sonde(map), x, y);
}
