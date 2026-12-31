"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_CENTER, MAP_STYLE, MAP_ZOOM } from "@/lib/map/style";
import { TILES_AVAILABLE, TILES_MODE } from "@/lib/map/tiles";
import { circleRing, contextBounds, installPlanStyle, loadPlanStyle, pickerLayerVisible } from "@/lib/map/plan";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import { visiblePlaceLabels } from "@/lib/map/placeLabels";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/** Un repère qui situe le point à poser : l'incident qu'une morgue mobile appuie, et les cercles de distance autour. */
export interface MapContext {
  ll: [number, number];
  /** Le nom lu par les lecteurs d'écran et dans la bulle (« INC-2616 · Séisme d'Al Haouz »). */
  label: string;
  /** Rayons des cercles, en kilomètres (deux rayons : la couronne entre eux est teintée). */
  ringsKm?: readonly number[];
}

interface Props {
  /** Point courant [lng, lat] — pilote le marqueur et le recentrage. */
  value: [number, number] | null;
  /** Clic sur la carte : remonte le point choisi au parent. */
  onPick: (ll: [number, number]) => void;
  labels: { hint: string; full: string; exit: string };
  /** Un repère autour duquel on pose le point (ADR 0035). */
  context?: MapContext | null;
}

type Base = "plan" | "sat";

/**
 * L'accent du thème, lu sur la racine : le marqueur prend la couleur du token
 * au lieu d'en porter une copie écrite ici.
 */
function accentColor(): string {
  const canaux = getComputedStyle(document.documentElement).getPropertyValue("--accent-fill").trim();
  return canaux ? `rgb(${canaux.split(/\s+/).join(", ")})` : "currentColor";
}

/** Clé de comparaison arrondie (évite les recentrages en boucle). */
const key = (ll: [number, number]) => `${ll[0].toFixed(5)},${ll[1].toFixed(5)}`;

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Les cercles autour du repère, et la couronne entre les deux premiers rayons. */
function ringsOf(ctx: MapContext | null | undefined): GeoJSON.FeatureCollection {
  if (!ctx?.ringsKm?.length) return EMPTY_FC;
  const radii = [...ctx.ringsKm].sort((a, b) => a - b);
  const features: GeoJSON.Feature[] = radii.map((km) => ({
    type: "Feature",
    properties: { kind: "ring", km },
    geometry: { type: "LineString", coordinates: circleRing(ctx.ll, km) },
  }));
  if (radii.length >= 2) {
    features.unshift({
      type: "Feature",
      properties: { kind: "band" },
      geometry: { type: "Polygon", coordinates: [circleRing(ctx.ll, radii[radii.length - 1]), circleRing(ctx.ll, radii[0]).reverse()] },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Bascule du fond (plan / satellite) : couches raster du mode souverain, fond
 * vectoriel du mode externe. Sans plan disponible, l'imagerie reste : un fond
 * vide ne situe rien. Le contour du Royaume n'est tracé que sans fond lisible.
 */
function applyPickerBase(map: maplibregl.Map, base: Base, planReady: boolean) {
  const set = (id: string, on: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  };
  const hasPlan = planReady || !!map.getLayer("plan");
  const sat = base === "sat" || !hasPlan;
  set("sat", sat);
  set("plan", !sat);
  set("lbl", true);
  set("pick-outline", !planReady);
  for (const layer of map.getStyle()?.layers ?? []) {
    const visible = pickerLayerVisible(layer, sat);
    if (visible !== null) set(layer.id, visible);
  }
}

/**
 * Carte réelle (MapLibre GL) où l'on pose un point : déclaration d'un
 * incident, fenêtres de création des capacités (ADR 0034, 0035).
 *
 * Le fond se LIT : en mode externe, le plan vectoriel (villes, villages,
 * routes, leurs noms) par défaut, ou l'imagerie avec les repères et les
 * routes ; sans fond lisible (hors ligne, mode souverain sans serveur de
 * tuiles), les provinces et les communes du référentiel et le contour du
 * Royaume sont écrits par-dessus. Un clic pose le point ; plein écran en
 * haut, côté fin de ligne.
 */
export function LocationPreviewMap({ value, onPick, labels, context }: Props) {
  const kc = useModules().console.compose;
  const t = useDict();
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const ctxMarkerRef = useRef<maplibregl.Marker | null>(null);
  const placeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const appliedRef = useRef<string>("");
  // Refs pour éviter les fermetures obsolètes dans les gestionnaires MapLibre.
  const onPickRef = useRef(onPick);
  const valueRef = useRef(value);
  const contextRef = useRef(context);
  const baseRef = useRef<Base>("plan");
  const refsRef = useRef({ provinces, cities });
  onPickRef.current = onPick;
  valueRef.current = value;
  contextRef.current = context;
  refsRef.current = { provinces, cities };

  const [full, setFull] = useState(false);
  const [base, setBase] = useState<Base>("plan");
  // Le fond vectoriel : en attente, posé, ou indisponible (on écrit alors nos propres noms).
  const [plan, setPlan] = useState<"pending" | "ready" | "none">(TILES_MODE === "external" ? "pending" : "none");
  const [ready, setReady] = useState(false);
  const planRef = useRef(plan);
  baseRef.current = base;
  planRef.current = plan;
  // Deux fonds à choisir seulement s'il y en a deux : le plan vectoriel, ou celui de la station.
  const canToggle = plan === "ready" || (TILES_MODE !== "external" && TILES_AVAILABLE);

  const placeMarker = (ll: [number, number]) => {
    const map = mapRef.current;
    if (!map) return;
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ color: accentColor() }).setLngLat(ll).addTo(map);
    } else {
      markerRef.current.setLngLat(ll);
    }
  };

  // --- initialisation (une seule fois) ---
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const init = valueRef.current;
    const ctx = contextRef.current;
    // Avec un incident pour repère, la carte s'ouvre sur l'incident ET le point.
    const cadre = ctx ? contextBounds(init, ctx.ll, ctx.ringsKm) : null;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: init ?? ctx?.ll ?? MAP_CENTER,
      zoom: init || ctx ? 12 : MAP_ZOOM,
      ...(cadre ? { bounds: cadre, fitBoundsOptions: { padding: 48, maxZoom: 14 } } : {}),
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric", maxWidth: 110 }), "bottom-left");
    map.getCanvas().style.cursor = "crosshair";

    map.on("click", (e) => {
      const ll: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      appliedRef.current = key(ll); // marque comme déjà appliqué → pas de recentrage
      placeMarker(ll);
      onPickRef.current(ll);
    });

    if (init) {
      appliedRef.current = key(init);
      placeMarker(init);
    }

    map.once("load", () => {
      // Le contour du Royaume (toujours) et les cercles autour du repère.
      map.addSource("pick-outline", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [...MOROCCO_POLY, MOROCCO_POLY[0]] } },
      });
      // Grossier (une cinquantaine de sommets) : lisible de loin, faux de près.
      map.addLayer({ id: "pick-outline", type: "line", source: "pick-outline", maxzoom: 8, paint: { "line-color": "#94a3b8", "line-width": 1.4, "line-opacity": 0.85 } });
      map.addSource("pick-rings", { type: "geojson", data: ringsOf(contextRef.current) });
      map.addLayer({ id: "pick-band", type: "fill", source: "pick-rings", filter: ["==", ["get", "kind"], "band"], paint: { "fill-color": "#22c55e", "fill-opacity": 0.12 } });
      map.addLayer({
        id: "pick-rings",
        type: "line",
        source: "pick-rings",
        filter: ["==", ["get", "kind"], "ring"],
        paint: { "line-color": "#16a34a", "line-width": 1.6, "line-dasharray": [2, 2] },
      });
      applyPickerBase(map, baseRef.current, planRef.current === "ready");
      setReady(true);
    });

    // Mode externe : le fond vectoriel (noms des villes, villages et routes),
    // le même que celui de la carte opérationnelle. Il arrive quand il arrive ;
    // s'il ne vient pas, on écrit nos propres noms.
    if (TILES_MODE === "external") {
      if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
        void maplibregl.setRTLTextPlugin("/vendor/mapbox-gl-rtl-text.js", true).catch(() => {
          /* les étiquettes arabes s'écriront sans mise en forme */
        });
      }
      void loadPlanStyle().then((style) => {
        if (mapRef.current !== map) return;
        if (!style) {
          setPlan("none");
          return;
        }
        const poser = () => {
          if (!map.getStyle()) return false;
          installPlanStyle(map, style);
          planRef.current = "ready";
          applyPickerBase(map, baseRef.current, true);
          setPlan("ready");
          return true;
        };
        if (!poser()) map.once("styledata", () => void poser());
      });
    }

    // Le conteneur peut être mesuré à 0 au montage (modale, chargement dynamique) :
    // on resynchronise la taille du canvas dès qu'il obtient ses dimensions réelles.
    const ro = new ResizeObserver(() => mapRef.current?.resize());
    if (containerRef.current) ro.observe(containerRef.current);

    const placeMarkers = placeMarkersRef.current;
    return () => {
      ro.disconnect();
      placeMarkers.forEach((mk) => mk.remove());
      placeMarkers.clear();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      ctxMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- reflète les changements externes (adresse / province / ville / coords) ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !value) return;
    if (key(value) === appliedRef.current) return; // provient de notre propre clic
    appliedRef.current = key(value);
    placeMarker(value);
    map.easeTo({ center: value, zoom: Math.max(map.getZoom(), 11), duration: 700 });
  }, [value]);

  // --- le fond suit la bascule ---
  useEffect(() => {
    const map = mapRef.current;
    if (map && ready) applyPickerBase(map, base, plan === "ready");
  }, [base, ready, plan]);

  // --- le repère (incident) et ses cercles ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("pick-rings") as maplibregl.GeoJSONSource | undefined)?.setData(ringsOf(context));
    if (!context) {
      ctxMarkerRef.current?.remove();
      ctxMarkerRef.current = null;
      return;
    }
    if (!ctxMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "pick-ctx";
      el.innerHTML =
        '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3z" fill="currentColor"/><path d="M12 9v5M12 16.6v.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
      ctxMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat(context.ll).addTo(map);
    } else {
      ctxMarkerRef.current.setLngLat(context.ll);
    }
    const el = ctxMarkerRef.current.getElement();
    el.setAttribute("title", context.label);
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", context.label);
  }, [context, ready]);

  // --- sans fond lisible : les noms du référentiel ---
  useEffect(() => {
    const map = mapRef.current;
    const store = placeMarkersRef.current;
    if (!map || !ready || plan !== "none") {
      store.forEach((mk) => mk.remove());
      store.clear();
      return;
    }
    const ctxLL = context?.ll ?? null;
    const draw = () => {
      const b = map.getBounds();
      // Pas de nom sous le repère de l'incident : il le cacherait, et l'incident se nomme lui-même.
      const ctxPx = ctxLL ? map.project(ctxLL) : null;
      const wanted = visiblePlaceLabels(
        refsRef.current.provinces,
        refsRef.current.cities,
        { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth(), zoom: map.getZoom() },
        (ll) => map.project(ll),
      ).filter((w) => {
        if (!ctxPx) return true;
        const p = map.project(w.ll);
        return Math.hypot(p.x - ctxPx.x, p.y - ctxPx.y) > 26;
      });
      const keep = new Set(wanted.map((w) => w.key));
      store.forEach((mk, k) => {
        if (!keep.has(k)) {
          mk.remove();
          store.delete(k);
        }
      });
      for (const w of wanted) {
        if (store.has(w.key)) continue;
        const el = document.createElement("div");
        el.className = `pick-place pick-place-${w.tier}`;
        el.textContent = w.name;
        el.setAttribute("dir", "auto");
        // Une commune : un point, son nom dessous ; une province : son nom au chef-lieu.
        const anchor = w.tier === "city" ? "top" : "center";
        store.set(w.key, new maplibregl.Marker({ element: el, anchor, offset: w.tier === "city" ? [0, -3] : [0, 0] }).setLngLat(w.ll).addTo(map));
      }
    };
    draw();
    map.on("moveend", draw);
    return () => {
      map.off("moveend", draw);
    };
  }, [ready, plan, provinces, cities, context?.ll]);

  // --- resynchronise la taille du canvas quand on (dé)bascule le plein écran ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const id = window.setTimeout(() => map.resize(), 60);
    return () => window.clearTimeout(id);
  }, [full]);

  // Échap ferme le plein écran (sans fermer la modale au-dessus).
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setFull(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [full]);

  const segment = (b: Base, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={base === b}
      onClick={() => setBase(b)}
      className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-semibold transition-colors max-lg:min-h-[40px] ${
        base === b ? "bg-sec text-white shadow-sm" : "text-fg-2 hover:text-fg"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      ref={wrapRef}
      className={
        full
          ? "fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-[9999] bg-app"
          : "relative h-full w-full overflow-hidden rounded-xl border border-line"
      }
    >
      {/* Style inline (position absolute) : bat la règle .maplibregl-map { position: relative }
          de la feuille MapLibre, sinon le conteneur retombe à une hauteur nulle. */}
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      {/* Indice discret */}
      <div className="pointer-events-none absolute start-2 top-2 z-10 max-w-[calc(100%-4.5rem)] rounded-md border border-line bg-surface/90 px-2 py-1 text-[11px] font-medium text-fg">
        {labels.hint}
      </div>

      {/* Fond : plan lisible ou imagerie annotée */}
      {canToggle && (
        <div
          role="radiogroup"
          aria-label={kc.base_label}
          className="absolute start-2 top-10 z-10 flex gap-0.5 rounded-lg border border-line bg-surface/95 p-0.5 shadow-raised"
        >
          {segment("plan", t.base_plan)}
          {segment("sat", t.base_sat)}
        </div>
      )}

      {/* Bouton plein écran / sortie — coin supérieur, côté fin de ligne */}
      <button
        type="button"
        onClick={() => setFull((f) => !f)}
        title={full ? labels.exit : labels.full}
        aria-label={full ? labels.exit : labels.full}
        className="absolute end-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface/90 text-fg shadow-raised transition-colors hover:bg-surface lg:h-9 lg:w-9"
      >
        <Icon path={full ? UI_ICONS.close : UI_ICONS.expand} size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
