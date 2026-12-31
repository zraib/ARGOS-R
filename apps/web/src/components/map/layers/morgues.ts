// ============================================================================
// components/map/layers/morgues.ts — les sites mortuaires sur la carte
//
// Un point par site : ardoise pour un site fixe, ambre pour une morgue mobile
// déployée (un site repliée ne se montre pas), rouge sombre quand il est
// plein ; son nom apparaît au survol. Un clic ouvre sa fiche dans le panneau
// de sélection. Pas de couche « symbol » pour le nom : le style de la carte
// n'a pas de serveur de glyphes (ni en fond externe, ni sans les polices du
// mode souverain) et MapLibre rejetterait la couche — une infobulle DOM
// suffit et marche partout. Idempotent : `setupStyle` rejoue tout après un
// changement de fond.
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import type { MorgueSite } from "@/lib/types";
import { MAP_PAPER, MORGUE_COLOR } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { hideWhenOccluded } from "@/components/map/parts/occlusion";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function setupMorgueLayers(map: maplibregl.Map): void {
  if (map.getSource("morgues")) return;
  map.addSource("morgues", { type: "geojson", data: VIDE });
  // Comme les autres repères opérationnels, les sites se retirent vu de
  // l'espace : sur le Maroc large de quelques pixels, ils ne feraient qu'un amas.
  map.addLayer({
    id: "morgues-halo",
    type: "circle",
    source: "morgues",
    minzoom: MARKERS_MIN_ZOOM,
    paint: { "circle-radius": 13, "circle-color": ["get", "color"], "circle-opacity": 0.22 },
  });
  map.addLayer({
    id: "morgues-circle",
    type: "circle",
    source: "morgues",
    minzoom: MARKERS_MIN_ZOOM,
    paint: { "circle-radius": 7, "circle-color": ["get", "color"], "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 2 },
  });
  const bulle = hideWhenOccluded(new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "morgue-bulle" }), map);
  map.on("mouseenter", "morgues-circle", (e) => {
    map.getCanvas().style.cursor = "pointer";
    const f = e.features?.[0];
    const label = f?.properties?.label;
    const geom = f?.geometry;
    if (typeof label !== "string" || geom?.type !== "Point") return;
    bulle.setLngLat(geom.coordinates as [number, number]).setText(label).addTo(map);
  });
  map.on("mouseleave", "morgues-circle", () => {
    map.getCanvas().style.cursor = "";
    bulle.remove();
  });
  map.on("click", "morgues-circle", (e) => {
    if (useArgos.getState().tracingArmed) return; // ce clic pose un point du dessin
    const id = e.features?.[0]?.properties?.id;
    if (typeof id === "string") useArgos.getState().select("morgue", id);
  });
}

/** Les sites à montrer : ceux de la couche, mobiles repliées exclues. */
export function applyMorgues(map: maplibregl.Map | null, morgues: readonly MorgueSite[], on: boolean, side: (m: MorgueSite) => string): void {
  const src = map?.getSource("morgues") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  src.setData({
    type: "FeatureCollection",
    features: on
      ? morgues
          .filter((m): m is MorgueSite & { ll: [number, number] } => Array.isArray(m.ll) && !(m.kind === "mobile" && !m.deployment))
          .map((m) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: m.ll },
            // Ambre : mobile ; ardoise foncée : régionale ; ardoise claire : de ville ; rouge sombre : plein.
            properties: { id: m.id, label: `${m.nom} · ${side(m)}`, color: m.statut === "full" ? MORGUE_COLOR.full : m.kind === "mobile" ? MORGUE_COLOR.mobile : m.level === "regional" ? MORGUE_COLOR.regional : MORGUE_COLOR.city },
          }))
      : [],
  });
}
