// ============================================================================
// components/map/layers/shake.ts — un séisme simulé sur la carte (ADR 0104)
//
// Ce que la carte montre d'un séisme joué : son épicentre, les zones d'égale
// intensité, chacune à la teinte de son degré et marquée de son chiffre
// romain, et les communes secouées, chacune d'un point à la mesure de ses
// habitants (ADR 0106) : on voit où sont les gens dans chaque zone. Aucune
// couche ne porte de texte : les étiquettes sont des éléments posés sur la
// carte.
//
// Le séisme simulé ne se voit que sur son écran : sur la carte d'une opération
// il se lirait comme un séisme survenu.
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { MAP_PAPER } from "@/lib/map/palette";
import { framePadding, screenIsRtl } from "@/lib/map/vue";
import { exposureOf, type Settlement } from "@/lib/quake/exposure";
import { roman } from "@/lib/quake/intensity";
import { EPICENTRE_COLOR, TOWN_COLOR, degreeColor } from "@/lib/quake/palette";
import { bandRing, destination, type QuakeRun } from "@/lib/quake/result";

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const DEGREE_PAINT: maplibregl.ExpressionSpecification = ["match", ["get", "degree"], 4, degreeColor(4), 5, degreeColor(5), 6, degreeColor(6), 7, degreeColor(7), 8, degreeColor(8), degreeColor(9)];

/** Ce que la carte garde d'un séisme entre deux réglages. */
class ShakeRuntime {
  shown: QuakeRun | null = null;
  /** Les communes comptées au dernier tracé : elles arrivent parfois après le séisme. */
  towns: readonly Settlement[] | null = null;
  labels: maplibregl.Marker[] = [];
}

const runtimes = new WeakMap<maplibregl.Map, ShakeRuntime>();
const runtimeOf = (map: maplibregl.Map): ShakeRuntime => {
  let rt = runtimes.get(map);
  if (!rt) {
    rt = new ShakeRuntime();
    runtimes.set(map, rt);
  }
  return rt;
};

/** Pose la source et les couches. À appeler une fois le style prêt ; un changement de fond les repose. */
export function setupShakeLayers(map: maplibregl.Map): void {
  if (map.getSource("shake-bands")) return;
  map.addSource("shake-bands", { type: "geojson", data: EMPTY });
  const before = map.getLayer("flood-maps-fill") ? "flood-maps-fill" : undefined;
  map.addLayer({ id: "shake-fill", type: "fill", source: "shake-bands", filter: ["==", ["get", "part"], "band"], paint: { "fill-color": DEGREE_PAINT, "fill-opacity": 0.26 } }, before);
  // Un liseré clair sous chaque limite : elle se lit sur la terre comme sur la mer.
  map.addLayer({ id: "shake-halo", type: "line", source: "shake-bands", filter: ["==", ["get", "part"], "edge"], paint: { "line-color": MAP_PAPER, "line-width": 3.4, "line-opacity": 0.6 } }, before);
  map.addLayer({ id: "shake-line", type: "line", source: "shake-bands", filter: ["==", ["get", "part"], "edge"], paint: { "line-color": DEGREE_PAINT, "line-width": 1.6 } }, before);
  map.addLayer({
    id: "shake-epicentre",
    type: "circle",
    source: "shake-bands",
    filter: ["==", ["get", "part"], "epicentre"],
    paint: { "circle-radius": 6.5, "circle-color": EPICENTRE_COLOR, "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 2.5 },
  });
  // Les communes secouées : un point à la mesure des habitants, sombre sur toutes les teintes de zone.
  map.addSource("shake-towns", { type: "geojson", data: EMPTY });
  map.addLayer({
    id: "shake-towns",
    type: "circle",
    source: "shake-towns",
    paint: {
      // La surface du point suit la population : 1 000 habitants à peine visibles, un million bien là.
      "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "pop"]], 30, 2, 320, 5, 1000, 12, 1800, 18],
      "circle-color": TOWN_COLOR,
      "circle-opacity": 0.62,
      "circle-stroke-color": MAP_PAPER,
      "circle-stroke-width": 1,
      "circle-stroke-opacity": 0.9,
    },
  });
  // Ce qui était montré avant le changement de fond ne l'est plus : tout se repose.
  runtimeOf(map).shown = null;
}

function chip(text: string, degree: number): HTMLElement {
  const el = document.createElement("div");
  el.className = "pointer-events-none flex items-center gap-1 whitespace-nowrap rounded-md border border-line bg-surface/95 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-fg shadow-sm";
  const dot = document.createElement("span");
  dot.className = "h-2 w-2 rounded-sm ring-1 ring-inset ring-fg/20";
  dot.style.background = degreeColor(degree);
  el.append(dot, document.createTextNode(text));
  el.style.zIndex = "50";
  return el;
}

/**
 * Dessine le séisme joué, ou l'efface. Les zones sont des couronnes : chacune
 * garde sa teinte, sans que celles du dessus l'assombrissent.
 */
export function applyShake(map: maplibregl.Map, run: QuakeRun | null, settlements: readonly Settlement[] = []): void {
  const rt = runtimeOf(map);
  const src = map.getSource("shake-bands") as maplibregl.GeoJSONSource | undefined;
  const towns = map.getSource("shake-towns") as maplibregl.GeoJSONSource | undefined;
  if (!src || (rt.shown === run && rt.towns === settlements)) return;
  rt.shown = run;
  rt.towns = settlements;
  for (const m of rt.labels) m.remove();
  rt.labels = [];
  if (!run) {
    src.setData(EMPTY);
    towns?.setData(EMPTY);
    return;
  }
  // Les plus peuplées dessous : une petite commune ne disparaît pas sous sa voisine.
  const shaken = [...exposureOf(run, settlements).communes].sort((a, b) => b.pop - a.pop);
  towns?.setData({ type: "FeatureCollection", features: shaken.map((c) => ({ type: "Feature", properties: { pop: c.pop, degree: c.degree }, geometry: { type: "Point", coordinates: c.ll } })) });
  const features: GeoJSON.Feature[] = [];
  // Du plus fort au plus faible : la couronne d'un degré va de sa limite à celle du degré au-dessus.
  let inner: [number, number][] | null = null;
  for (const band of run.bands) {
    const ring = bandRing(run, band);
    features.push({ type: "Feature", properties: { part: "band", degree: band.degree }, geometry: { type: "Polygon", coordinates: inner ? [ring, inner] : [ring] } });
    // Une zone qui dépasse la distance où l'équation a été ajustée n'a pas de limite à montrer.
    if (!band.beyond) features.push({ type: "Feature", properties: { part: "edge", degree: band.degree }, geometry: { type: "LineString", coordinates: ring } });
    rt.labels.push(new maplibregl.Marker({ element: chip(roman(band.degree), band.degree), anchor: "bottom", offset: [0, -2] }).setLngLat(destination(run.epicentre, 0, band.radiusKm)).addTo(map));
    inner = [...ring].reverse();
  }
  features.push({ type: "Feature", properties: { part: "epicentre" }, geometry: { type: "Point", coordinates: run.epicentre } });
  src.setData({ type: "FeatureCollection", features });
}

/** La carte vient sur le séisme : la zone des premiers dégâts et celle d'au-dessous, pour voir où il s'arrête. */
export function frameShake(map: maplibregl.Map, run: QuakeRun, duration = 900): void {
  // La zone la plus large qui reste lisible : le degré V, ou le plus faible que le séisme atteint.
  const wide = run.bands.find((b) => b.degree === 5) ?? run.bands[run.bands.length - 1];
  const km = Math.max(40, wide?.radiusKm ?? 40);
  const bounds = new maplibregl.LngLatBounds();
  for (const bearing of [0, 90, 180, 270]) bounds.extend(destination(run.epicentre, bearing, km));
  const el = map.getContainer();
  const desk = el.clientWidth >= 1024;
  map.fitBounds(bounds, {
    padding: framePadding(desk ? { top: 110, bottom: 120, start: 430, end: 70 } : { top: 150, bottom: Math.round(el.clientHeight * 0.5), start: 24, end: 24 }, screenIsRtl()),
    maxZoom: 9,
    duration,
  });
}

/** Ce que le magasin porte du séisme simulé, posé sur la carte ; rien hors de son écran. */
export function syncShake(map: maplibregl.Map, on: boolean): void {
  const st = useArgos.getState();
  applyShake(map, on ? st.shakeRun : null, st.cities);
  if (on && st.shakeLook && st.shakeRun) {
    st.lookAtShake(false);
    frameShake(map, st.shakeRun, 700);
  }
}
