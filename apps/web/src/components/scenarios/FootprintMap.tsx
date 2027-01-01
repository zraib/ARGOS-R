"use client";

// L'emprise d'un résultat enregistré, dessinée sur la fiche du scénario
// (ADR 0111) : les contours que le simulateur a laissés au registre, sur le
// même fond que les autres petites cartes de la plateforme. On lit ; on ne
// règle rien ici — rejouer le scénario se fait sur la carte du simulateur.

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE } from "@/lib/map/style";
import { TILES_MODE } from "@/lib/map/tiles";
import { installPlanStyle, loadPlanStyle } from "@/lib/map/plan";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import { footprintFeatures, type Footprint } from "@/lib/scenario-footprint";

/**
 * Le fond lisible quand il existe : le plan (vectoriel en mode externe, celui
 * de la station en mode souverain) ; sinon l'imagerie reste, et sans aucun
 * fond le contour du Royaume situe encore l'emprise.
 */
function showPlan(map: maplibregl.Map, planReady: boolean) {
  const set = (id: string, on: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  };
  const plan = planReady || !!map.getLayer("plan");
  set("sat", !plan);
  set("plan", plan);
  set("emprise-royaume", !planReady);
}

export function FootprintMap({
  footprint,
  place,
  placeLabel,
  label,
}: {
  footprint: Footprint;
  /** Le lieu du scénario [lng, lat] : le point d'où part le phénomène. */
  place: [number, number];
  placeLabel: string;
  /** Ce que la carte montre, pour qui ne la voit pas. */
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const shown = useRef(footprint);
  shown.current = footprint;
  // Le résultat peut être remplacé pendant que la fiche est ouverte : la carte suit sans se reconstruire.
  const key = JSON.stringify([footprint.bounds, footprint.zones.map((z) => [z.key, z.ring.length])]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      bounds: shown.current.bounds,
      fitBoundsOptions: { padding: 28, maxZoom: 13 },
      attributionControl: false,
      // La fiche défile : la molette reste à la fiche, on zoome aux boutons.
      scrollZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric", maxWidth: 110 }), "bottom-left");

    const marker = new maplibregl.Marker({ color: "#0f172a", scale: 0.7 }).setLngLat(place).addTo(map);
    const el = marker.getElement();
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", placeLabel);
    el.setAttribute("title", placeLabel);

    let planReady = false;
    map.once("load", () => {
      // Grossier (une cinquantaine de sommets) : lisible de loin, et seulement sans fond.
      map.addSource("emprise-royaume", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [...MOROCCO_POLY, MOROCCO_POLY[0]] } },
      });
      map.addLayer({ id: "emprise-royaume", type: "line", source: "emprise-royaume", maxzoom: 8, paint: { "line-color": "#94a3b8", "line-width": 1.4, "line-opacity": 0.85 } });
      map.addSource("emprise", { type: "geojson", data: footprintFeatures(shown.current) });
      map.addLayer({ id: "emprise-fond", type: "fill", source: "emprise", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.22 } });
      map.addLayer({ id: "emprise-trait", type: "line", source: "emprise", paint: { "line-color": ["get", "color"], "line-width": 2 } });
      showPlan(map, planReady);
    });

    if (TILES_MODE === "external") {
      if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
        void maplibregl.setRTLTextPlugin("/vendor/mapbox-gl-rtl-text.js", true).catch(() => {
          /* les étiquettes arabes s'écriront sans mise en forme */
        });
      }
      void loadPlanStyle().then((style) => {
        if (mapRef.current !== map || !style) return;
        const poser = () => {
          if (!map.getStyle()) return false;
          installPlanStyle(map, style);
          planReady = true;
          showPlan(map, true);
          return true;
        };
        if (!poser()) map.once("styledata", () => void poser());
      });
    }

    // Dans une fenêtre, le conteneur peut être mesuré à zéro au montage.
    const ro = new ResizeObserver(() => mapRef.current?.resize());
    ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      marker.remove();
      map.remove();
      mapRef.current = null;
    };
    // La carte se construit une fois ; ce qui change ensuite passe par l'effet suivant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      (map.getSource("emprise") as maplibregl.GeoJSONSource | undefined)?.setData(footprintFeatures(shown.current));
      map.fitBounds(shown.current.bounds, { padding: 28, maxZoom: 13, duration: 0 });
    };
    if (map.getSource("emprise")) apply();
    else map.once("load", apply);
  }, [key]);

  // Une carte ne se retourne pas avec le sens de lecture : l'échelle et les boutons gardent leur place.
  return <div ref={containerRef} dir="ltr" role="region" aria-label={label} className="h-56 w-full overflow-hidden rounded-xl border border-line sm:h-64" />;
}
