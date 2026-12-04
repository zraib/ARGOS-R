// ============================================================================
// components/map/parts/occlusion.ts — une bulle passée derrière le globe
//
// MapLibre sait estomper une bulle dont le point est passé de l'autre côté de
// la planète (`locationOccludedOpacity`), mais une bulle transparente prend
// toujours la souris et la tabulation : son bouton « fermer » resterait
// atteignable sur la face visible, sans rien montrer. Ici, elle est retirée
// pour de bon (`visibility: hidden`) tant que son point est caché, et revient
// avec lui.
// ============================================================================

import type maplibregl from "maplibre-gl";

/** Branche la bulle sur la caméra ; à appeler AVANT `addTo` (l'ouverture fait le premier test). */
export function hideWhenOccluded(popup: maplibregl.Popup, map: maplibregl.Map): maplibregl.Popup {
  const maj = () => {
    const el = popup.getElement();
    if (!el || !popup.isOpen()) return;
    const cachee = map.transform.isLocationOccluded(popup.getLngLat());
    el.style.visibility = cachee ? "hidden" : "";
  };
  popup.on("open", () => {
    map.on("move", maj);
    maj();
  });
  popup.on("close", () => map.off("move", maj));
  return popup;
}
