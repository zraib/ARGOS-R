// ============================================================================
// components/map/layers/tsunami.ts — un tsunami simulé sur la carte (ADR 0101)
//
// Ce que la carte montre d'un tsunami, du large vers la côte :
//   la faille     son contour, son bord le plus proche de la surface, l'épicentre
//   la mer        la surface qui monte et descend, peinte depuis les images
//                 du calcul par le socle commun (`layers/spread.ts`)
//   les heures    les lignes d'égale heure d'arrivée du front
//   la côte       le trait de côte teinté au niveau du message, et un point
//                 par ville du littoral
//
// Aucune couche ne porte de texte : les étiquettes sont des éléments posés sur
// la carte, écrits dans la langue de l'écran.
//
// La carte n'a qu'une ligne à écrire pour tout cela : `setupTsunamiLayers` à
// la pose du style, `useTsunamiOnMap` pour la suite.
// ============================================================================

import { useEffect, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { formatNumber, tpl } from "@/lib/i18n/format";
import { distKm } from "@/lib/geo";
import { MAP_PAPER } from "@/lib/map/palette";
import { framePadding, screenIsRtl } from "@/lib/map/vue";
import { COAST_POINTS, coastName } from "@/lib/tsunami/coast";
import { TSUNAMI_ISOCHRONE_COLOR, TSUNAMI_LEVEL_COLOR, TSUNAMI_SOURCE_COLOR, tsunamiPalette } from "@/lib/tsunami/palette";
import type { Isochrone, ShoreMark, TsunamiView } from "@/lib/tsunami/run";
import { faultOutline, sourceOf, type TsunamiSource } from "@/lib/tsunami/source";
import { SpreadRuntime, applySpreadSim, playSpread, type SpreadLayerIds, type SpreadPlayback } from "@/components/map/layers/spread";

const IDS: SpreadLayerIds = { source: "tsunami-sim", layer: "tsunami-sim-raster", before: "flood-maps-fill", smooth: true };
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Ce que la carte garde d'un tsunami entre deux images. */
class TsunamiRuntime extends SpreadRuntime {
  /** Ce qui est déjà posé : on ne réécrit une source que si sa donnée a changé. */
  isochrones: Isochrone[] | null = null;
  shore: ShoreMark[] | null = null;
  labels: maplibregl.Marker[] = [];
  town: maplibregl.Marker | null = null;
  /** Ce qui est posé des villes : qui est atteint, à quel niveau, laquelle est choisie. */
  coast = "";
  townText = "";
}

const runtimes = new WeakMap<maplibregl.Map, TsunamiRuntime>();
const runtimeOf = (map: maplibregl.Map): TsunamiRuntime => {
  let rt = runtimes.get(map);
  if (!rt) {
    rt = new TsunamiRuntime();
    runtimes.set(map, rt);
  }
  return rt;
};

const LEVEL_PAINT: maplibregl.ExpressionSpecification = ["match", ["get", "level"], "watch", TSUNAMI_LEVEL_COLOR.watch, "advisory", TSUNAMI_LEVEL_COLOR.advisory, TSUNAMI_LEVEL_COLOR.information];

/**
 * Pose les sources et les couches, puis ce que le magasin porte déjà. À appeler une fois le style prêt.
 * `adjusting` : la carte est celle du simulateur, la faille qu'on y règle se voit avant même le calcul.
 */
export function setupTsunamiLayers(map: maplibregl.Map, adjusting: boolean): void {
  if (map.getSource("tsunami-fault")) return;
  for (const id of ["tsunami-fault", "tsunami-iso", "tsunami-shore", "tsunami-coast"]) map.addSource(id, { type: "geojson", data: EMPTY });
  // Les lignes d'égale heure : un liseré clair dessous, pour qu'elles se lisent sur la mer comme sur la vague.
  map.addLayer({
    id: "tsunami-iso-halo",
    type: "line",
    source: "tsunami-iso",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": MAP_PAPER, "line-width": ["case", ["get", "hour"], 4, 3], "line-opacity": 0.55 },
  });
  map.addLayer({
    id: "tsunami-iso-line",
    type: "line",
    source: "tsunami-iso",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": TSUNAMI_ISOCHRONE_COLOR, "line-width": ["case", ["get", "hour"], 1.8, 1.1], "line-opacity": 0.8, "line-dasharray": [3, 2.5] },
  });
  // Le trait de côte : un liseré clair dessous, la couleur du niveau dessus.
  map.addLayer({
    id: "tsunami-shore-halo",
    type: "circle",
    source: "tsunami-shore",
    filter: ["!=", ["get", "level"], "information"],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 2.6, 7, 4.6, 10, 8], "circle-color": MAP_PAPER, "circle-opacity": 0.9 },
  });
  map.addLayer({
    id: "tsunami-shore-dot",
    type: "circle",
    source: "tsunami-shore",
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 1.6, 7, 3.2, 10, 6], "circle-color": LEVEL_PAINT, "circle-opacity": ["match", ["get", "level"], "information", 0.55, 1] },
  });
  map.addLayer({ id: "tsunami-fault-fill", type: "fill", source: "tsunami-fault", filter: ["==", ["get", "part"], "plane"], paint: { "fill-color": TSUNAMI_SOURCE_COLOR, "fill-opacity": 0.1 } });
  map.addLayer({
    id: "tsunami-fault-line",
    type: "line",
    source: "tsunami-fault",
    filter: ["==", ["get", "part"], "plane"],
    paint: { "line-color": TSUNAMI_SOURCE_COLOR, "line-width": 1.4, "line-dasharray": [2, 2] },
  });
  // Le bord de la faille le plus proche de la surface : c'est de ce côté qu'elle affleure.
  map.addLayer({
    id: "tsunami-fault-top",
    type: "line",
    source: "tsunami-fault",
    filter: ["==", ["get", "part"], "top"],
    layout: { "line-cap": "round" },
    paint: { "line-color": TSUNAMI_SOURCE_COLOR, "line-width": 3.2 },
  });
  map.addLayer({
    id: "tsunami-fault-centre",
    type: "circle",
    source: "tsunami-fault",
    filter: ["==", ["get", "part"], "centre"],
    paint: { "circle-radius": 6, "circle-color": TSUNAMI_SOURCE_COLOR, "circle-stroke-color": MAP_PAPER, "circle-stroke-width": 2 },
  });
  map.addLayer({
    id: "tsunami-coast-dot",
    type: "circle",
    source: "tsunami-coast",
    paint: {
      "circle-radius": ["case", ["get", "focus"], 8, 5.5],
      "circle-color": ["case", ["get", "reached"], LEVEL_PAINT, MAP_PAPER],
      "circle-stroke-color": ["case", ["get", "reached"], MAP_PAPER, TSUNAMI_LEVEL_COLOR.information],
      "circle-stroke-width": 2,
    },
  });
  const st = useArgos.getState();
  applySource(map, shownSource(st.tsunamiSim, adjusting ? sourceOf(st.tsunamiSetup, st.tsunamiEpicentre) : null));
  applyWave(map, st.tsunamiSim, st.tsunamiProgress, st.tsunamiPlaying);
  applyCoast(map, st.tsunamiSim, st.tsunamiProgress, st.tsunamiFocus);
  if (st.tsunamiLook) lookAtSource(map);
}

const setData = (map: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);

/**
 * La faille à montrer : celle du calcul affiché, sinon celle qu'on est en train de régler. Hors du
 * simulateur il n'y a rien à régler : la carte d'une opération ne montre pas une faille par défaut.
 */
const shownSource = (run: TsunamiView | null, adjusted: TsunamiSource | null): TsunamiSource | null => run?.source ?? adjusted;

/** Dessine une faille : on voit où elle est, et de quel côté elle affleure. */
function applySource(map: maplibregl.Map, source: TsunamiSource | null): void {
  if (!source) {
    setData(map, "tsunami-fault", EMPTY);
    return;
  }
  const ring = faultOutline(source);
  setData(map, "tsunami-fault", {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { part: "plane" }, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } },
      { type: "Feature", properties: { part: "top" }, geometry: { type: "LineString", coordinates: [ring[0], ring[1]] } },
      { type: "Feature", properties: { part: "centre" }, geometry: { type: "Point", coordinates: source.ll } },
    ],
  });
}

function applyWave(map: maplibregl.Map, run: TsunamiView | null, progress: number, playing: boolean): void {
  applySpreadSim(runtimeOf(map), map, run, progress, playing, IDS, tsunamiPalette, true);
}

/** Les mots que la carte écrit : ils viennent de l'écran, dans sa langue. */
export interface TsunamiMapWords {
  minutes: (m: number) => string;
  /** « Casablanca · 51 min · 2,4 m ». */
  town: (name: string, arrivalS: number | null, heightM: number) => string;
}

function chip(text: string, strong = false): HTMLElement {
  const el = document.createElement("div");
  el.className = `pointer-events-none whitespace-nowrap rounded-md border border-line bg-surface/95 px-1.5 py-0.5 text-[11px] tabular-nums shadow-sm ${strong ? "font-semibold text-fg" : "font-medium text-fg-2"}`;
  el.textContent = text;
  // Ce que dit le calcul passe devant les repères de la carte.
  el.style.zIndex = strong ? "60" : "50";
  return el;
}

/** Les lignes d'égale heure et leurs étiquettes, le trait de côte au niveau du message. Réécrits seulement quand le calcul les a changés. */
function applyMarks(map: maplibregl.Map, run: TsunamiView | null, words: TsunamiMapWords): void {
  const rt = runtimeOf(map);
  const isochrones = run?.isochrones ?? null;
  if (rt.isochrones !== isochrones) {
    rt.isochrones = isochrones;
    for (const m of rt.labels) m.remove();
    rt.labels = [];
    setData(map, "tsunami-iso", {
      type: "FeatureCollection",
      features: (isochrones ?? []).map((iso) => ({ type: "Feature", properties: { minutes: iso.minutes, hour: iso.minutes % 60 === 0 }, geometry: { type: "MultiLineString", coordinates: iso.segments } })),
    });
    for (const iso of isochrones ?? []) {
      if (iso.label) rt.labels.push(new maplibregl.Marker({ element: chip(words.minutes(iso.minutes)) }).setLngLat(iso.label).addTo(map));
    }
  }
  const shore = run?.shore ?? null;
  if (rt.shore !== shore) {
    rt.shore = shore;
    setData(map, "tsunami-shore", {
      type: "FeatureCollection",
      features: (shore ?? []).map((s) => ({ type: "Feature", properties: { level: s.level }, geometry: { type: "Point", coordinates: s.ll } })),
    });
  }
}

/**
 * Les villes du littoral : vides tant que le front n'y est pas, à la couleur du
 * niveau ensuite. La lecture appelle ceci à chaque image : rien n'est réécrit
 * tant qu'aucune ville ne change.
 */
function applyCoast(map: maplibregl.Map, run: TsunamiView | null, progress: number, focus: string | null, words?: TsunamiMapWords): void {
  const rt = runtimeOf(map);
  const towns = run && run.wet ? run.coast.filter((c) => c.cells.length > 0) : [];
  const t = run ? progress * run.horizonS : 0;
  const reached = (c: { arrivalS: number | null }) => c.arrivalS !== null && c.arrivalS <= t;
  const key = towns.map((c) => `${c.id}:${reached(c) ? c.level : "-"}${c.id === focus ? "*" : ""}`).join("|");
  if (key !== rt.coast) {
    rt.coast = key;
    setData(map, "tsunami-coast", {
      type: "FeatureCollection",
      features: towns.map((c) => ({ type: "Feature", properties: { id: c.id, level: c.level, reached: reached(c), focus: c.id === focus }, geometry: { type: "Point", coordinates: c.ll } })),
    });
  }
  const town = focus ? towns.find((c) => c.id === focus) : undefined;
  const text = town && words ? words.town(coastName(town, useArgos.getState().lang), town.arrivalS, town.heightM) : "";
  if (text === rt.townText && (text === "" || rt.town)) return;
  rt.townText = text;
  rt.town?.remove();
  rt.town = town && text ? new maplibregl.Marker({ element: chip(text, true), anchor: "bottom", offset: [0, -12] }).setLngLat(town.ll).addTo(map) : null;
}

/** Le golfe de Cadix et la côte atlantique : ce qu'on regarde tant qu'aucune source n'est posée. */
const HOME_BOUNDS: [[number, number], [number, number]] = [
  [-13.5, 29.5],
  [-5, 37.5],
];

/** La carte montre la faille et la côte qu'elle menace. */
function frameSource(map: maplibregl.Map, source: TsunamiSource | null, duration = 1200): void {
  const bounds = new maplibregl.LngLatBounds();
  if (source) {
    for (const p of faultOutline(source)) bounds.extend(p);
    for (const c of COAST_POINTS) if (distKm(source.ll, c.ll) < 900) bounds.extend(c.ll);
  } else {
    bounds.extend(HOME_BOUNDS[0]).extend(HOME_BOUNDS[1]);
  }
  const wide = map.getContainer().clientWidth >= 1100;
  map.fitBounds(bounds, { padding: framePadding({ top: 110, bottom: 130, start: wide ? 440 : 24, end: 70 }, screenIsRtl()), maxZoom: 7, duration });
}

/** L'écran du simulateur vient de s'ouvrir : la carte vient sur la source qu'il règle. Une demande ne sert qu'une fois. */
function lookAtSource(map: maplibregl.Map): void {
  const st = useArgos.getState();
  st.lookAtTsunami(false);
  frameSource(map, st.tsunamiSim?.source ?? sourceOf(st.tsunamiSetup, st.tsunamiEpicentre), 700);
}

const PLAYBACK: SpreadPlayback = {
  get: () => useArgos.getState().tsunamiProgress,
  set: (p) => useArgos.setState({ tsunamiProgress: p }),
  stop: () => useArgos.getState().setTsunamiPlaying(false),
};

/**
 * Tient la carte à jour de ce que le magasin porte : la faille qu'on règle, la
 * vague, les heures, la côte. Sans effet tant que le style n'est pas posé —
 * `setupTsunamiLayers` rattrape alors tout d'un coup.
 */
export function useTsunamiOnMap(mapRef: RefObject<maplibregl.Map | null>, readyRef: RefObject<boolean>, adjusting: boolean): void {
  const setup = useArgos((s) => s.tsunamiSetup);
  const epicentre = useArgos((s) => s.tsunamiEpicentre);
  const run = useArgos((s) => s.tsunamiSim);
  const frames = useArgos((s) => s.tsunamiFrames);
  const phase = useArgos((s) => s.tsunamiPhase);
  const progress = useArgos((s) => s.tsunamiProgress);
  const playing = useArgos((s) => s.tsunamiPlaying);
  const focus = useArgos((s) => s.tsunamiFocus);
  const look = useArgos((s) => s.tsunamiLook);
  const dict = useArgos((s) => s.modulesDict.simu.tsu);
  const lang = useArgos((s) => s.lang);

  const live = () => (readyRef.current ? mapRef.current : null);

  useEffect(() => {
    const map = live();
    // Pendant un calcul, c'est SA faille qu'on voit, pas celle qu'on est en train de régler.
    if (map) applySource(map, shownSource(run, adjusting ? sourceOf(setup, epicentre) : null));
  }, [setup, epicentre, run, adjusting]);

  useEffect(() => {
    const map = live();
    if (map) applyWave(map, run, playing ? useArgos.getState().tsunamiProgress : progress, playing);
  }, [run, frames, progress, playing]);

  useEffect(() => {
    const map = live();
    if (map) return playSpread(runtimeOf(map), map, run, playing, PLAYBACK, tsunamiPalette, true);
  }, [run, playing]);

  useEffect(() => {
    const map = live();
    if (!map) return;
    const words: TsunamiMapWords = {
      minutes: (m) => (m % 60 === 0 ? tpl(dict.clock_h, { h: m / 60 }) : m < 60 ? tpl(dict.clock_min, { m }) : tpl(dict.clock_hm, { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") })),
      town: (name, arrivalS, heightM) =>
        [name, arrivalS === null ? null : words.minutes(Math.round(arrivalS / 60)), tpl(dict.height_m, { v: formatNumber(heightM, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, lang) })].filter(Boolean).join(" · "),
    };
    applyMarks(map, run, words);
    applyCoast(map, run, progress, focus, words);
  }, [run, frames, phase, progress, focus, dict, lang]);

  // Un calcul qui démarre amène la carte sur sa faille et la côte qu'elle menace.
  useEffect(() => {
    const map = live();
    if (map && run) frameSource(map, run.source);
  }, [run]);

  // L'écran du simulateur s'ouvre : la carte vient sur la source. Si le style n'est pas prêt, `setupTsunamiLayers` s'en charge.
  useEffect(() => {
    const map = live();
    if (map && look) lookAtSource(map);
  }, [look]);

  // Une ville choisie dans le panneau : la carte y va.
  useEffect(() => {
    const map = live();
    const town = focus ? run?.coast.find((c) => c.id === focus) : undefined;
    if (!map || !town) return;
    // La ville vient au milieu de ce qui se voit : à côté du panneau au bureau, au-dessus de la feuille au doigt.
    const wide = map.getContainer().clientWidth >= 1100;
    map.easeTo({ center: town.ll, zoom: Math.max(map.getZoom(), 7.5), offset: wide ? [screenIsRtl() ? -200 : 200, 0] : [0, -110], duration: 900 });
  }, [focus, run]);
}
