// ============================================================================
// components/map/layers/shelters.ts — les abris sur la carte (ADR 0034)
//
// Un point par abri du registre Abris, à sa position, comme les sites
// mortuaires : sarcelle quand il reste des places, ambre sous tension, rouge
// une fois complet (les paliers de la console Abris, `occupancyLevel`) ; son
// nom et ses places au survol. Un clic l'ouvre dans le panneau de sélection.
// Pas de couche « symbol » : le style de la carte n'a pas de serveur de
// glyphes (voir `morgues.ts`). Idempotent : `setupStyle` rejoue tout après un
// changement de fond.
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import type { Shelter } from "@/lib/data/modules";
import { MAP_PAPER, SHELTER_COLOR } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { hideWhenOccluded } from "@/components/map/parts/occlusion";
import { occupancyLevel } from "@/lib/entites";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function setupShelterLayers(map: maplibregl.Map): void {
  if (map.getSource("shelters")) return;
  map.addSource("shelters", { type: "geojson", data: VIDE });
  map.addLayer({
    id: "shelters-halo",
    type: "circle",
    source: "shelters",
    minzoom: MARKERS_MIN_ZOOM,
    paint: { "circle-radius": 12, "circle-color": ["get", "color"], "circle-opacity": 0.2 },
  });
  // Un carré arrondi se lirait mieux qu'un rond, mais `circle` n'a pas de forme :
  // le trait épais blanc distingue l'abri du site mortuaire, au trait fin.
  map.addLayer({
    id: "shelters-circle",
    type: "circle",
    source: "shelters",
    minzoom: MARKERS_MIN_ZOOM,
    paint: { "circle-radius": 6.5, "circle-color": ["get", "color"], "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 3 },
  });
  const bulle = hideWhenOccluded(new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "morgue-bulle" }), map);
  map.on("mouseenter", "shelters-circle", (e) => {
    map.getCanvas().style.cursor = "pointer";
    const f = e.features?.[0];
    const label = f?.properties?.label;
    const geom = f?.geometry;
    if (typeof label !== "string" || geom?.type !== "Point") return;
    bulle.setLngLat(geom.coordinates as [number, number]).setText(label).addTo(map);
  });
  map.on("mouseleave", "shelters-circle", () => {
    map.getCanvas().style.cursor = "";
    bulle.remove();
  });
  map.on("click", "shelters-circle", (e) => {
    if (useArgos.getState().tracingArmed) return; // ce clic pose un point du dessin
    const id = e.features?.[0]?.properties?.id;
    if (typeof id === "string") useArgos.getState().select("shelter", id);
  });
}

/** Les abris à montrer : ceux qui ont une position, si la couche est allumée. */
export function applyShelters(map: maplibregl.Map | null, shelters: readonly Shelter[], on: boolean, places: (s: Shelter) => string): void {
  const src = map?.getSource("shelters") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData({
    type: "FeatureCollection",
    features: on
      ? shelters
          .filter((s): s is Shelter & { ll: [number, number] } => Array.isArray(s.ll))
          .map((s) => {
            const pct = s.capacity > 0 ? (100 * Math.max(0, s.occupants)) / s.capacity : s.occupants > 0 ? 100 : 0;
            const niveau = occupancyLevel(pct);
            const color = niveau === "critique" ? SHELTER_COLOR.full : niveau === "tendu" ? SHELTER_COLOR.tight : SHELTER_COLOR.ok;
            return {
              type: "Feature" as const,
              geometry: { type: "Point" as const, coordinates: s.ll },
              properties: { id: s.id, label: `${s.nom} · ${places(s)}`, color },
            };
          })
      : [],
  });
}
