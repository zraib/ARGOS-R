"use client";

// ============================================================================
// components/map/parts/GlobeView.tsx — le globe nu de l'accueil
//
// Pour les rôles qui n'ont pas accès à la carte opérationnelle (morgue,
// matériel) : la même Terre que la carte — même imagerie, même atmosphère,
// même caméra qui suit la fenêtre des sections — et rien d'autre. Aucune
// couche, aucun repère, aucun appel à l'API : ce rôle n'a pas à voir où sont
// les unités ni les incidents, et ce fond ne doit rien charger qui le lui
// montrerait. On peut le faire tourner, à la souris comme au doigt.
//
// Chargé hors rendu serveur par `components/map/GlobeBackdrop.tsx`.
// ============================================================================

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/components/map/globe.css";
import { useArgos, useModules } from "@/lib/store";
import { BACKDROP_STYLE } from "@/lib/map/style";
import { GLOBE_SPACE } from "@/lib/map/globe";
import { initialCamera, useHomeCamera } from "@/components/map/parts/useHomeCamera";
import { mapLocale } from "@/components/map/parts/mapLocale";
import { collapseAttributionOnTouch } from "@/components/map/parts/attribution";

export function GlobeView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const c = useModules().carte;

  useEffect(() => {
    const host = containerRef.current;
    if (!host || mapRef.current) return;
    const depart = initialCamera(true, host);
    const map = new maplibregl.Map({
      container: host,
      locale: mapLocale(useArgos.getState().modulesDict.carte),
      // Clone profond : MapLibre mute l'objet style qu'on lui passe.
      style: structuredClone(BACKDROP_STYLE),
      center: depart.view.center,
      zoom: depart.view.zoom,
      pitch: depart.view.pitch,
      bearing: depart.view.bearing,
      // La mention des sources de l'imagerie reste, comme sur la carte.
      attributionControl: { compact: true },
    });
    map.setPadding(depart.padding);
    collapseAttributionOnTouch(map);
    mapRef.current = map;
    // Accès console dev, comme la carte opérationnelle.
    const dev = window as unknown as { __map?: maplibregl.Map };
    if (process.env.NODE_ENV !== "production") map.once("load", () => (dev.__map = map));
    return () => {
      map.remove();
      if (dev.__map === map) delete dev.__map;
      mapRef.current = null;
    };
  }, []);

  // Après l'effet de création : la carte existe quand la caméra s'y branche.
  useHomeCamera(mapRef, containerRef, true);

  // MapLibre nomme son canevas et le bouton des sources une fois, à leur
  // création : un changement de langue les renomme ici.
  useEffect(() => {
    mapRef.current?.getCanvas().setAttribute("aria-label", c.map_canvas);
    const bouton = containerRef.current?.querySelector(".maplibregl-ctrl-attrib-button");
    bouton?.setAttribute("aria-label", c.map_attribution);
    bouton?.setAttribute("title", c.map_attribution);
  }, [c.map_canvas, c.map_attribution]);

  // `h-full` dans un cadre `absolute` : MapLibre impose `position: relative`
  // à son conteneur, un `absolute inset-0` posé dessus serait écrasé. Le
  // cadre porte `carte-page` : la mention des sources prend la place et
  // l'habillage de celle de la carte opérationnelle (`globals.css`), au-dessus
  // des boutons flottants de la coquille, côté fin de ligne ; `carte-nue` :
  // sous lg, sans rail d'outils au-dessus d'elle, elle prend le haut du coin
  // (`globe.css`).
  return (
    <div className="carte-page carte-nue absolute inset-0">
      <div ref={containerRef} className="h-full w-full" style={{ background: GLOBE_SPACE }} />
    </div>
  );
}
