// ============================================================================
// components/map/layers/quakes.ts — la couche sismique (EMSC) : anneau pulsé,
// point plein, bandeau collé au séisme sélectionné.
// Code déplacé verbatim depuis MapCanvas.tsx (R-7).
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { formatNumber, labelValue } from "@/lib/i18n/format";
import { hideWhenOccluded } from "@/components/map/parts/occlusion";
import { qLocalTime, esc, qMagHex, QUAKE_COLOR, QUAKE_HALO_R, QUAKE_DOT_R, quakePulseRadius } from "@/lib/map/canvas/quakes";
import type { Lang } from "@/lib/types";
import type { ArgosState } from "@/lib/store";

type Quake = ArgosState["quakes"][number];

/** Pose la couche (appelée par setupStyle ; idempotente). `bound` évite de doubler les gestionnaires de survol. */
export function setupQuakeLayers(map: maplibregl.Map, isMeasuring: () => boolean, bound: { current: boolean }): void {
    // Couche sismique (EMSC) : marqueur distinct — anneau pulsé (ping sonar)
    // + point plein bordé, couleur/rayon pilotés par la magnitude.
    if (!map.getSource("quakes")) {
      map.addSource("quakes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      // Anneau de pulsation (rayon/opacité animés dans la boucle rAF).
      map.addLayer({
        id: "quakes-pulse",
        type: "circle",
        source: "quakes",
        paint: {
          "circle-radius": QUAKE_HALO_R,
          "circle-color": QUAKE_COLOR,
          "circle-opacity": 0.3,
        },
      });
      // Point plein bordé de blanc (plus gros qu'avant).
      map.addLayer({
        id: "quakes-circle",
        type: "circle",
        source: "quakes",
        paint: {
          "circle-radius": QUAKE_DOT_R,
          "circle-color": QUAKE_COLOR,
          "circle-opacity": 0.95,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });
      // Alimentation initiale (les séismes peuvent déjà être chargés).
      const qs = useArgos.getState();
      (map.getSource("quakes") as maplibregl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: qs.quakes.map((q) => ({ type: "Feature" as const, properties: { mag: q.mag, id: q.id }, geometry: { type: "Point" as const, coordinates: q.ll } })),
      });
      const qvis = qs.quakesOn ? "visible" : "none";
      map.setLayoutProperty("quakes-pulse", "visibility", qvis);
      map.setLayoutProperty("quakes-circle", "visibility", qvis);
      // Curseur main au survol d'un séisme (indique qu'il est cliquable).
      if (!bound.current) {
        map.on("mouseenter", "quakes-circle", () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "quakes-circle", () => { map.getCanvas().style.cursor = isMeasuring() ? "crosshair" : ""; });
        bound.current = true;
      }
    }
}

/** Données + visibilité de la couche. */
export function syncQuakes(map: maplibregl.Map, quakes: Quake[], quakesOn: boolean): void {
  const src = map.getSource("quakes") as maplibregl.GeoJSONSource | undefined;
  if (!src) return; // source posée par setupStyle (populée à ce moment-là)
  src.setData({
    type: "FeatureCollection",
    features: quakes.map((q) => ({ type: "Feature" as const, properties: { mag: q.mag, id: q.id }, geometry: { type: "Point" as const, coordinates: q.ll } })),
  });
  const vis = quakesOn ? "visible" : "none";
  if (map.getLayer("quakes-circle")) map.setLayoutProperty("quakes-circle", "visibility", vis);
  if (map.getLayer("quakes-pulse")) map.setLayoutProperty("quakes-pulse", "visibility", vis);
}

/** Pulsation « ping sonar » (throttle ~15 im/s dans la boucle rAF). */
export function pulseQuakes(map: maplibregl.Map, now: number): void {
  if (!map.getLayer("quakes-pulse")) return;
  const tt = (now % 1800) / 1800; // 0 → 1
  map.setPaintProperty("quakes-pulse", "circle-radius", quakePulseRadius(1 + tt * 1.6));
  map.setPaintProperty("quakes-pulse", "circle-opacity", 0.4 * (1 - tt));
}

/** Bandeau de détail COLLÉ au séisme (popup ancrée au point). L'appelant le retire. */
export function quakePopup(map: maplibregl.Map, q: Quake, lang: Lang): maplibregl.Popup {

  const fx = FLUX[lang];
  const mc = qMagHex(q.mag);
  const { dict: t, modulesDict } = useArgos.getState();
  const fermer = modulesDict.carte.close;
  const fixe = (v: number, decimales: number) => formatNumber(v, { minimumFractionDigits: decimales, maximumFractionDigits: decimales }, lang);
  const profondeur = `${formatNumber(Math.round(Math.abs(q.depth)), undefined, lang)}\u00a0${fx.seis_km}`;
  const el = document.createElement("div");
  el.style.width = "300px";
  // Texte et fond suivent le thème (classes du design system) ; seule la
  // pastille de magnitude garde sa couleur de classe, la même que le point.
  // La région et l'agence viennent du flux : elles gardent leur sens de lecture.
  // Les coordonnées restent en chiffres latins, latitude puis longitude.
  el.innerHTML = `
    <div class="flex items-start gap-2.5 p-3">
      <span class="inline-flex min-w-[44px] items-center justify-center rounded-lg px-2 py-1 text-[14px] font-bold tabular-nums" style="background:${mc.bg};color:${mc.fg}">${esc(fixe(q.mag, 1))}</span>
      <div class="min-w-0 flex-1">
        <div dir="auto" class="truncate text-[13px] font-semibold text-fg">${esc(q.region)}</div>
        <div class="mt-1.5 text-[11px] leading-relaxed tabular-nums text-fg-2">
          ${esc(labelValue(t, fx.seis_col_depth, profondeur))} · ${labelValue(t, esc(fx.seis_agency), `<bdi>${esc(q.agency)}</bdi>`)}<br/>
          ${esc(labelValue(t, fx.seis_local, qLocalTime(q.time, lang)))}<br/>
          <bdi dir="ltr" class="font-mono">${q.lat.toFixed(3)}, ${q.lon.toFixed(3)}</bdi>
        </div>
      </div>
      <button type="button" data-close aria-label="${esc(fermer)}" title="${esc(fermer)}" class="-me-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:w-9">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>`;
  el.querySelector("[data-close]")?.addEventListener("click", () => useArgos.getState().selectQuake(null));
  // Séisme passé de l'autre côté du globe : son bandeau disparaît avec lui,
  // et ne prend plus ni la souris ni la tabulation.
  const popup = hideWhenOccluded(new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 20, maxWidth: "320px", className: "quake-popup" }), map)
    .setLngLat(q.ll)
    .setDOMContent(el)
    .addTo(map);
  return popup;
}
