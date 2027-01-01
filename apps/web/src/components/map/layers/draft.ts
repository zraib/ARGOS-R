// ============================================================================
// components/map/layers/draft.ts — le dessin en cours sur la carte
//
// Un tracé officiel (ADR 0057) ou un croquis (ADR 0088) se dessinent du même
// geste : on touche pour poser un point, on glisse une poignée pour l'ajuster,
// et un fil suit le curseur jusqu'au point suivant. Ce fichier ne sait pas ce
// qu'on dessine : l'appelant lui donne la forme et ce que devient le dessin.
// ============================================================================

import maplibregl from "maplibre-gl";
import { MAP_INK, MAP_PAPER } from "@/lib/map/palette";
import { haversineKm } from "@/lib/map/routing";
import type { LngLat } from "@/lib/map/vue";
import { useArgos } from "@/lib/store";
import { strokePoints } from "@/lib/sketches";
import { offset } from "@/lib/tracings";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Ce que la carte montre d'un dessin. */
export interface DraftLook {
  pts: readonly LngLat[];
  color: string;
  geometry: GeoJSON.Geometry | null;
  /** Le centre est posé : son bord se tire. */
  radiusM?: number;
  /** Les points se suivent, numérotés ; le fil du curseur part du dernier. `closed` : il revient au premier. */
  path?: "open" | "closed";
  /** La pointe d'une flèche ; `icon`, l'image posée par `sketches.ts`. */
  head?: { ll: LngLat; bearing: number; icon: string } | null;
  /** Ce qui s'écrira là : on le voit pendant qu'on le tape. */
  text?: string;
  /** Un geste a tout dessiné : pas de poignées, elles couvriraient le trait. */
  bare?: boolean;
}

export interface DraftHand<D> {
  draft: D;
  look: (d: D) => DraftLook;
  move: (d: D, i: number, ll: LngLat) => D;
  resize: (d: D, m: number) => D;
  commit: (next: (d: D) => D) => void;
  names: { vertex: (n: number) => string; radius: string };
}

export class DraftRuntime {
  handles: maplibregl.Marker[] = [];
  /** Une poignée est sous le doigt : on ne rebâtit rien. */
  dragging = false;
  look: DraftLook | null = null;
}

export function setupDraftLayers(map: maplibregl.Map): void {
  if (map.getSource("dessin")) return;
  map.addSource("dessin", { type: "geojson", data: VIDE });
  map.addSource("dessin-fil", { type: "geojson", data: VIDE });
  const color: maplibregl.ExpressionSpecification = ["get", "color"];
  map.addLayer({ id: "dessin-fill", type: "fill", source: "dessin", filter: ["==", "$type", "Polygon"], paint: { "fill-color": color, "fill-opacity": 0.2 } });
  map.addLayer({ id: "dessin-casing", type: "line", source: "dessin", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": MAP_PAPER, "line-width": 6, "line-opacity": 0.9 } });
  map.addLayer({ id: "dessin-line", type: "line", source: "dessin", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 3 } });
  map.addLayer({
    id: "dessin-pointe",
    type: "symbol",
    source: "dessin",
    filter: ["==", "$type", "Point"],
    layout: { "icon-image": ["get", "icon"], "icon-rotate": ["get", "bearing"], "icon-anchor": "top", "icon-offset": [0, -5], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true },
  });
  map.addLayer({ id: "dessin-fil", type: "line", source: "dessin-fil", paint: { "line-color": color, "line-width": 2, "line-dasharray": [2, 2] } });
}

/** Un dessin prend-il les clics ? L'outil est ouvert, et un tracé ou un croquis est commencé. */
export const drafting = (st = useArgos.getState()): boolean => st.tracingArmed && (st.tracingDraft !== null || st.sketchDraft !== null);

const sourceOf = (map: maplibregl.Map, id: string) => map.getSource(id) as maplibregl.GeoJSONSource | undefined;

/** Le dessin en cours : sa forme, et ses points qu'on glisse. `null` : plus rien. */
export function applyDraft<D>(rt: DraftRuntime, map: maplibregl.Map | null, hand: DraftHand<D> | null): void {
  if (!map || !sourceOf(map, "dessin")) return;
  const look = hand ? hand.look(hand.draft) : null;
  rt.look = look;
  paint(map, look);
  followCursor(rt, map, null);
  if (rt.dragging) return;
  rt.handles.forEach((m) => m.remove());
  rt.handles = [];
  if (!hand || !look || look.bare) return;

  const handle = (at: LngLat, text: string, name: string, small: boolean, live: (ll: LngLat) => D, commit: (ll: LngLat) => void) => {
    const el = document.createElement("div");
    el.className = "carte-sommet";
    el.innerHTML = `<div class="${small ? "est-petit" : ""}" style="color:${MAP_INK}">${text}</div>`;
    if (look.text) el.append(Object.assign(document.createElement("span"), { className: "carte-sommet-texte", textContent: look.text, dir: "auto" }));
    el.style.setProperty("--pin", look.color);
    el.addEventListener("click", (e) => e.stopPropagation());
    const mk = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(at).addTo(map);
    // Après `addTo` : MapLibre écrit son propre nom sur chaque repère.
    el.setAttribute("aria-label", name);
    el.title = name;
    const here = (): LngLat => {
      const { lng, lat } = mk.getLngLat();
      return [lng, lat];
    };
    mk.on("dragstart", () => {
      rt.dragging = true;
    });
    mk.on("drag", () => paint(map, hand.look(live(here()))));
    mk.on("dragend", () => {
      rt.dragging = false;
      commit(here());
    });
    rt.handles.push(mk);
  };

  look.pts.forEach((p, i) => {
    handle(p, look.path ? String(i + 1) : "", hand.names.vertex(i + 1), look.pts.length > 30, (ll) => hand.move(hand.draft, i, ll), (ll) => hand.commit((d) => hand.move(d, i, ll)));
  });
  if (look.radiusM !== undefined && look.pts.length === 1) {
    // Une poignée sur le bord : on règle le rayon sur la carte, à l'œil.
    const center = look.pts[0];
    const radius = (ll: LngLat) => Math.max(10, Math.round(haversineKm(center, ll) * 100) * 10);
    handle(offset(center, look.radiusM / 1000, 90), "↔", hand.names.radius, false, (ll) => hand.resize(hand.draft, radius(ll)), (ll) => hand.commit((d) => hand.resize(d, radius(ll))));
  }
}

function paint(map: maplibregl.Map, look: DraftLook | null): void {
  const head = look?.head;
  sourceOf(map, "dessin")?.setData({
    type: "FeatureCollection",
    features: [
      ...(look?.geometry ? [{ type: "Feature" as const, properties: { color: look.color }, geometry: look.geometry }] : []),
      ...(head ? [{ type: "Feature" as const, properties: { icon: head.icon, bearing: head.bearing }, geometry: { type: "Point" as const, coordinates: head.ll } }] : []),
    ],
  });
}

/**
 * Un trait tiré d'un seul geste : la carte ne bouge plus sous le doigt, le
 * trait suit, et `done` reçoit ses points allégés. Un deuxième doigt annule :
 * c'est un pincement, on voulait zoomer. Rend de quoi tout remettre en place.
 */
export function captureStroke(map: maplibregl.Map, color: string, done: (pts: LngLat[]) => void): () => void {
  const host = map.getCanvasContainer();
  let stroke: { x: number; y: number }[] | null = null;
  let pointer = -1;
  const at = (e: PointerEvent) => {
    const box = host.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const ll = (p: { x: number; y: number }): LngLat => {
    const { lng, lat } = map.unproject([p.x, p.y]);
    return [lng, lat];
  };
  const show = (pts: LngLat[]) => paint(map, pts.length > 1 ? { pts, color, geometry: { type: "LineString", coordinates: pts } } : null);
  const drop = () => {
    stroke = null;
    show([]);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if (!e.isPrimary) return drop();
    stroke = [at(e)];
    pointer = e.pointerId;
  };
  const move = (e: PointerEvent) => {
    if (!stroke || e.pointerId !== pointer) return;
    const p = at(e);
    const last = stroke[stroke.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 2) return;
    stroke.push(p);
    show(stroke.map(ll));
  };
  const up = (e: PointerEvent) => {
    if (!stroke || e.pointerId !== pointer) return;
    const pts = strokePoints(stroke);
    stroke = null;
    if (pts.length > 1) done(pts.map(ll));
    else show([]);
  };
  map.dragPan.disable();
  host.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", drop);
  return () => {
    map.dragPan.enable();
    host.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", drop);
  };
}

/** Le fil : du dernier point au curseur, et de là au premier si le contour se ferme. `null` l'efface. */
export function followCursor(rt: DraftRuntime, map: maplibregl.Map, at: LngLat | null): void {
  const look = rt.look;
  const pts = look?.pts ?? [];
  const on = at !== null && look?.path !== undefined && pts.length > 0 && !rt.dragging;
  const coordinates = on ? [pts[pts.length - 1], at, ...(look.path === "closed" && pts.length > 1 ? [pts[0]] : [])] : [];
  sourceOf(map, "dessin-fil")?.setData(on ? { type: "Feature", properties: { color: look.color }, geometry: { type: "LineString", coordinates: coordinates.map((p) => [...p]) } } : VIDE);
}
