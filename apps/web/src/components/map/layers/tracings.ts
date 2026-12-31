// ============================================================================
// components/map/layers/tracings.ts — les périmètres, barrages et itinéraires
// de la conduite, et le dessin en cours (ADR 0057)
//
// Un périmètre est une zone teintée, un itinéraire un trait épais cerné
// d'encre, un barrage un repère en travers. La couleur dit la consigne
// (`TRACING_COLOR`) ; le trait plein dit « en place », le tireté « prévu ».
// Un tracé levé quitte la carte. Les noms sont des repères HTML : le style de
// la carte n'a pas de serveur de glyphes (voir `morgues.ts`).
// Idempotent : `setupStyle` rejoue tout après un changement de fond.
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { esc } from "@/lib/map/canvas/quakes";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { MAP_INK, MAP_LABEL_STYLE, MAP_PAPER, MAP_SELECT_RING, MAP_STATE, TRACING_COLOR } from "@/lib/map/palette";
import { haversineKm } from "@/lib/map/routing";
import { framePadding, screenIsRtl, type LngLat } from "@/lib/map/vue";
import { OPERATIONAL_MARKER_CLASS } from "@/components/map/layers/markers";
import { TRACING_LIMITS, anchorOf, boundsOf, draftShape, lineOf, movePoint, offset, ringOf, type TracingDraft, type TracingView } from "@/lib/tracings";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
/** En deçà, les noms se marcheraient dessus : seuls la forme et les barrages restent. */
export const NAMES_MIN_ZOOM = 9;

/** Couleur du dessin en cours : hors de toute consigne, il n'en a pas encore. */
const DRAFT_COLOR = "#E879F9";

/** Les repères HTML posés sur la carte, à retirer avant d'en poser d'autres. */
export class TracingsRuntime {
  markers: maplibregl.Marker[] = [];
  draft: maplibregl.Marker[] = [];
  /** Un point du dessin est en train d'être glissé : on ne rebâtit pas les repères sous le doigt. */
  dragging = false;
}

/** Pose les couches (appelée par setupStyle ; idempotente). Les zones sous les repères, le dessin en dernier. */
export function setupTracingLayers(map: maplibregl.Map): void {
  if (map.getSource("tracings")) return;
  map.addSource("tracings", { type: "geojson", data: VIDE });
  const planned: maplibregl.ExpressionSpecification = ["==", ["get", "state"], "planned"];
  const sel: maplibregl.ExpressionSpecification = ["==", ["get", "sel"], 1];
  map.addLayer({
    id: "tracings-fill",
    type: "fill",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["==", "$type", "Polygon"],
    paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", sel, 0.26, planned, 0.07, 0.16] },
  });
  // Le cerne d'encre détache le trait de l'imagerie comme d'un fond clair.
  map.addLayer({
    id: "tracings-casing",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": MAP_INK, "line-opacity": 0.65, "line-width": ["+", ["get", "width"], ["case", sel, 5, 2.5]] },
  });
  map.addLayer({
    id: "tracings-line",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["!=", "state", "planned"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": ["+", ["get", "width"], ["case", sel, 1.5, 0]] },
  });
  map.addLayer({
    id: "tracings-line-planned",
    type: "line",
    source: "tracings",
    minzoom: MARKERS_MIN_ZOOM,
    filter: ["==", "state", "planned"],
    paint: { "line-color": ["get", "color"], "line-width": ["+", ["get", "width"], ["case", sel, 1.5, 0]], "line-dasharray": [2, 1.4] },
  });

  map.addSource("tracing-draft", { type: "geojson", data: VIDE });
  map.addLayer({ id: "tracing-draft-fill", type: "fill", source: "tracing-draft", filter: ["==", "$type", "Polygon"], paint: { "fill-color": DRAFT_COLOR, "fill-opacity": 0.18 } });
  map.addLayer({ id: "tracing-draft-casing", type: "line", source: "tracing-draft", paint: { "line-color": MAP_INK, "line-width": 5.5, "line-opacity": 0.6 } });
  map.addLayer({ id: "tracing-draft-line", type: "line", source: "tracing-draft", paint: { "line-color": DRAFT_COLOR, "line-width": 3 } });

  for (const id of ["tracings-fill", "tracings-line", "tracings-line-planned"]) {
    map.on("mouseenter", id, () => {
      if (!useArgos.getState().tracingArmed) map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", id, () => {
      if (!useArgos.getState().tracingArmed) map.getCanvas().style.cursor = "";
    });
  }
}

/** Le tracé sous le clic : un trait d'abord, puis la plus petite zone qui contient le point. */
export function tracingAt(map: maplibregl.Map, point: maplibregl.PointLike): string | null {
  const layers = ["tracings-line", "tracings-line-planned"].filter((id) => map.getLayer(id));
  if (layers.length === 0) return null;
  const { x, y } = maplibregl.Point.convert(point);
  const line = map.queryRenderedFeatures([[x - 5, y - 5], [x + 5, y + 5]], { layers })[0];
  const zones = map.queryRenderedFeatures([x, y], { layers: ["tracings-fill"] });
  const zone = zones.sort((a, b) => Number(a.properties.area) - Number(b.properties.area))[0];
  const id = (line ?? zone)?.properties.id;
  return typeof id === "string" ? id : null;
}

/** Un barrage : une barre pleine quand personne ne passe, ouverte au milieu quand les secours passent ; évidé tant qu'il n'est que prévu. */
function roadblockHtml(color: string, open: boolean, planned: boolean, selected: boolean): string {
  const ink = planned ? color : MAP_PAPER;
  const bar = open ? "M6 11h4.4v4H6zM15.6 11H20v4h-4.4z" : "M6 11h14v4H6z";
  return `<div style="width:26px;height:26px;border-radius:8px;${selected ? MAP_SELECT_RING : ""}"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" style="display:block">
    <rect x="1.5" y="1.5" width="23" height="23" rx="7" fill="${planned ? MAP_INK : color}" stroke="${planned ? color : MAP_INK}" stroke-width="2" ${planned ? 'stroke-dasharray="4 2.6"' : ""}/>
    <path d="${bar}" fill="${ink}"/></svg></div>`;
}

function marker(map: maplibregl.Map, at: LngLat, html: string, name: string, className: string, onClick: () => void, anchor: maplibregl.PositionAnchor = "center"): maplibregl.Marker {
  const el = document.createElement("div");
  el.className = className;
  el.innerHTML = html;
  el.style.cursor = "pointer";
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  const mk = new maplibregl.Marker({ element: el, anchor }).setLngLat(at).addTo(map);
  // Après `addTo` : MapLibre écrit son propre nom sur chaque repère.
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", name);
  el.title = name;
  return mk;
}

/** Les tracés prévus ou en place, et leurs noms. `name` : ce qu'un repère dit au lecteur d'écran et au survol. */
export function applyTracings(rt: TracingsRuntime, map: maplibregl.Map | null, tracings: readonly TracingView[], on: boolean, selected: string | null, name: (t: TracingView) => string): void {
  const src = map?.getSource("tracings") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  rt.markers.forEach((m) => m.remove());
  rt.markers = [];
  // Un tracé levé n'est plus sur la carte ; choisi dans la liste, il s'y revoit en gris, le temps de le lire.
  const shown = on ? tracings.filter((t) => t.state !== "lifted" || t.id === selected) : [];
  const colorOf = (t: TracingView) => (t.state === "lifted" ? MAP_STATE.neutral : TRACING_COLOR[t.rule]);
  src.setData({
    type: "FeatureCollection",
    features: shown.flatMap((t): GeoJSON.Feature[] => {
      const properties = { id: t.id, color: colorOf(t), state: t.state === "active" ? "active" : "planned", sel: t.id === selected ? 1 : 0, width: t.kind === "route" ? 4.5 : 2.5, area: t.areaKm2 ?? 0 };
      if (t.kind === "perimeter") return [{ type: "Feature", properties, geometry: { type: "Polygon", coordinates: [ringOf(t)] } }];
      if (t.kind === "route") return [{ type: "Feature", properties, geometry: { type: "LineString", coordinates: lineOf(t) } }];
      return [];
    }),
  });
  for (const t of shown) {
    const open = () => useArgos.getState().select("trace", t.id);
    const at = anchorOf(t);
    if (t.kind === "roadblock") rt.markers.push(marker(map, at, roadblockHtml(colorOf(t), t.rule === "rescue", t.state !== "active", t.id === selected), name(t), OPERATIONAL_MARKER_CLASS, open));
    const label = `<div dir="auto" style="${MAP_LABEL_STYLE}font-size:11.5px;padding:1px 6px;max-width:210px;overflow:hidden;text-overflow:ellipsis;border-inline-start:3px solid ${colorOf(t)};margin-${t.kind === "roadblock" ? "top:17px" : "bottom:3px"}">${esc(t.name)}</div>`;
    rt.markers.push(marker(map, at, label, name(t), `${OPERATIONAL_MARKER_CLASS} carte-nom`, open, t.kind === "roadblock" ? "top" : "bottom"));
  }
}

/** Le dessin en cours : sa forme, et ses points qu'on glisse. */
export function applyDraft(
  rt: TracingsRuntime,
  map: maplibregl.Map | null,
  draft: TracingDraft | null,
  names: { vertex: (n: number) => string; radius: string },
  change: (next: (d: TracingDraft) => TracingDraft) => void,
): void {
  const src = map?.getSource("tracing-draft") as maplibregl.GeoJSONSource | undefined;
  if (!map || !src) return;
  paintDraft(src, draft);
  if (rt.dragging) return;
  rt.draft.forEach((m) => m.remove());
  rt.draft = [];
  if (!draft) return;

  const handle = (at: LngLat, text: string, name: string, onDrag: (ll: LngLat) => TracingDraft, commit: (ll: LngLat) => void) => {
    const el = document.createElement("div");
    el.className = "carte-sommet";
    el.innerHTML = `<div style="width:20px;height:20px;border-radius:999px;display:flex;align-items:center;justify-content:center;font:700 10px/1 Inter,system-ui,sans-serif;color:${MAP_INK};background:${DRAFT_COLOR};box-shadow:0 0 0 2px ${MAP_PAPER},0 0 0 3.5px ${MAP_INK};cursor:grab">${text}</div>`;
    el.addEventListener("click", (e) => e.stopPropagation());
    const mk = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(at).addTo(map);
    el.setAttribute("aria-label", name);
    el.title = name;
    const here = (): LngLat => {
      const { lng, lat } = mk.getLngLat();
      return [lng, lat];
    };
    mk.on("dragstart", () => {
      rt.dragging = true;
    });
    mk.on("drag", () => paintDraft(src, onDrag(here())));
    mk.on("dragend", () => {
      rt.dragging = false;
      commit(here());
    });
    rt.draft.push(mk);
  };

  const circle = draft.kind === "perimeter" && draft.shape === "circle";
  draft.pts.forEach((p, i) => {
    handle(p, circle || draft.kind === "roadblock" ? "" : String(i + 1), names.vertex(i + 1), (ll) => movePoint(draft, i, ll), (ll) => change((d) => movePoint(d, i, ll)));
  });
  if (circle && draft.pts.length === 1) {
    // Une poignée sur le bord : on règle le rayon sur la carte, à l'œil.
    const center = draft.pts[0];
    const radius = (ll: LngLat) => Math.min(TRACING_LIMITS.radiusMax, Math.max(TRACING_LIMITS.radiusMin, Math.round((haversineKm(center, ll) * 1000) / 10) * 10));
    handle(offset(center, draft.radiusM / 1000, 90), "↔", names.radius, (ll) => ({ ...draft, radiusM: radius(ll) }), (ll) => change((d) => ({ ...d, radiusM: radius(ll) })));
  }
}

function paintDraft(src: maplibregl.GeoJSONSource, d: TracingDraft | null): void {
  if (!d || d.pts.length === 0) return void src.setData(VIDE);
  const shape = draftShape(d);
  const ring = ringOf(shape);
  const geometry: GeoJSON.Geometry | null = ring.length
    ? { type: "Polygon", coordinates: [ring] }
    : d.kind !== "roadblock" && d.pts.length > 1
      ? { type: "LineString", coordinates: d.kind === "route" ? lineOf(shape) : d.pts }
      : null;
  src.setData(geometry ? { type: "Feature", properties: {}, geometry } : VIDE);
}

/** Amène la carte sur un tracé : un barrage de près, le reste en entier. */
export function focusTracing(map: maplibregl.Map | null, t: TracingView): void {
  if (!map) return;
  if (t.kind === "roadblock") {
    map.flyTo({ center: anchorOf(t), zoom: Math.max(map.getZoom(), 12.5), duration: 1200 });
    return;
  }
  const [w, s, e, n] = boundsOf(t);
  // Au bureau, le panneau est au départ et la fiche du tracé à la fin : la forme se loge entre les deux.
  const large = map.getContainer().clientWidth >= 1024;
  const padding = framePadding(large ? { top: 80, bottom: 100, start: 440, end: 400 } : { top: 110, bottom: 60, start: 30, end: 30 }, screenIsRtl());
  map.fitBounds([[w, s], [e, n]], { padding, maxZoom: 14, duration: 1200 });
}
