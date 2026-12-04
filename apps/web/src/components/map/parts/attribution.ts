// ============================================================================
// components/map/parts/attribution.ts — la mention des sources, repliée au doigt
//
// En mode compact, MapLibre DÉPLIE la mention à sa première apparition (elle
// ne se replie qu'au premier glissé de la carte). Sur un téléphone, ce texte
// dépliée couvre une rangée entière de la carte, sous la fenêtre des sections
// comme ailleurs : sous lg, elle part repliée — son bouton la déplie.
// ============================================================================

import type maplibregl from "maplibre-gl";

/** Sous lg, replie la mention des sources dès que MapLibre la pose dépliée. Une fois : ensuite, c'est l'opérateur qui décide. */
export function collapseAttributionOnTouch(map: maplibregl.Map): void {
  if (typeof window === "undefined" || !window.matchMedia?.("(max-width: 1023px)").matches) return;
  const replier = (): boolean => {
    const el = map.getContainer().querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show");
    if (!el) return false;
    el.classList.remove("maplibregl-compact-show");
    el.removeAttribute("open");
    return true;
  };
  if (replier()) return;
  // Le contrôle de MapLibre écoute les mêmes évènements, abonné avant nous à
  // la création de la carte : quand on passe, il vient de déplier.
  const guetter = () => {
    if (!replier()) return;
    map.off("styledata", guetter);
    map.off("sourcedata", guetter);
  };
  map.on("styledata", guetter);
  map.on("sourcedata", guetter);
}
