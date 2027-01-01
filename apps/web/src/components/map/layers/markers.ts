// ============================================================================
// components/map/layers/markers.ts — ce qui est posé sur la carte
//
// Opérations, unités, santé, abris, morgues, postes et convois : chacun devient
// un repère (`lib/map/markers.ts`) que le registre pose, met à jour ou retire
// (`pinBoard.ts`). Un convoi est à la position que le serveur lui donne
// (boîtier, point de situation, ou estimation à l'heure) ; il bouge quand les
// mouvements sont relus, toutes les 20 s tant que la couche est affichée, pas
// entre deux lectures (ADR 0028, 0067).
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { onSiteOf } from "@/lib/engagements";
import { hospKind } from "@/lib/hospitals";
import { onSiteSlot } from "@/lib/map/declutter";
import {
  PIN_RANK,
  convoyPin,
  damagePin,
  fieldLL,
  fieldMarkerName,
  healthPin,
  hospMarkerName,
  incidentMarkerName,
  incidentPin,
  morgueMarkerName,
  morguePin,
  postMarkerName,
  postPin,
  sevDigit,
  shelterMarkerName,
  shelterPin,
  unitMarkerName,
  unitPin,
  vehMarkerName,
  type MarkerWording,
} from "@/lib/map/markers";
import { POST_FILL, postCaption, postCode } from "@/lib/posts";
import { MAP_PAPER } from "@/lib/map/palette";
import { PIN_COLOR } from "@/lib/map/pins";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { damageTitle } from "@/lib/damage";
import { sideOfMorgue } from "@/lib/sides";
import { lngLatOnPlanet } from "@/components/map/parts/surface";
import { onTheRoad } from "@/lib/transport";
import type { MarkerKind } from "@/lib/types";
import { PinBoard, type Pin } from "./pinBoard";
import { NAMES_MIN_ZOOM } from "./tracings";

export { OPERATIONAL_MARKER_CLASS, mkEl, nameMarker } from "./pinBoard";

export class MarkersRuntime {
  board = new PinBoard();
  /** Dernière position du pointeur sur la carte (px CSS) : où un poste a été lâché. */
  pointeur: { x: number; y: number } | null = null;
  /** La carte dont le pointeur est suivi (une carte recréée se re-branche). */
  suivie: maplibregl.Map | null = null;
}

/**
 * Suit le pointeur sur la carte. Un repère qu'on traîne dans l'espace reste
 * accroché à l'horizon (MapLibre ramène tout pixel hors du globe sur son bord) :
 * seul le pointeur dit qu'il a été lâché dans le vide.
 */
function suivrePointeur(rt: MarkersRuntime, map: maplibregl.Map): void {
  if (rt.suivie === map) return;
  rt.suivie = map;
  const noter = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
    rt.pointeur = { x: e.point.x, y: e.point.y };
  };
  map.on("mousemove", noter);
  map.on("touchmove", noter);
}

/** Les dictionnaires courants, pour nommer les repères dans la langue de l'écran. */
export function markerWording(): MarkerWording {
  const st = useArgos.getState();
  return { t: st.dict, c: st.modulesDict.carte, sante: st.modulesDict.sante, moyens: st.modulesDict.moyens };
}

/** Un poste lâché écrit sa nouvelle place ; lâché dans l'espace, il revient à la sienne. */
function dropPost(rt: MarkersRuntime, map: maplibregl.Map, id: string, from: [number, number], mk: maplibregl.Marker): void {
  const ptr = rt.pointeur;
  if (ptr && !lngLatOnPlanet(map, ptr.x, ptr.y)) {
    mk.setLngLat(from);
    return;
  }
  const { lng, lat } = mk.getLngLat();
  void useArgos.getState().movePost(id, [lng, lat]).then((ecrit) => {
    if (!ecrit) useArgos.getState().showToast(useArgos.getState().dict.toast_fail);
  });
}

/** Tout ce qui est à montrer, d'après les couches allumées et ce qui est choisi. */
function pinsToShow(rt: MarkersRuntime, map: maplibregl.Map): Pin[] {
  const state = useArgos.getState();
  const L = state.layers;
  const sm = state.selMarker;
  const w = markerWording();
  const isSel = (kind: MarkerKind, id: string) => !!sm && sm.kind === kind && sm.id === id;
  const pins: Pin[] = [];

  // Une opération close a quitté la carte ; on la retrouve par sa couche, ou en la choisissant.
  for (const i of state.incidents) {
    const sel = isSel("inc", i.id);
    const closed = i.st === "closed";
    if (!sel && !(closed ? L.closedOps : L.incidents)) continue;
    pins.push({
      kind: "inc",
      id: i.id,
      ll: i.ll,
      spec: incidentPin(i, state.incidentTypes.find((x) => x.id === i.type)?.icon, sel),
      name: incidentMarkerName(i, w),
      rank: closed ? PIN_RANK.closed : PIN_RANK.incident + 10 * sevDigit(i.sev),
    });
  }

  if (L.units) {
    // Une unité arrivée sur zone se lit là où elle est : rangée sous la pointe de son opération.
    const zones = new Map(state.units.map((u) => [u.id, state.incidents.find((i) => i.id === onSiteOf(u.id, state.engagements))]));
    const count = (id: string) => [...zones.values()].filter((z) => z?.id === id).length;
    const ranks = new Map<string, number>();
    for (const u of state.units) {
      const zone = zones.get(u.id);
      const at = zone ? (ranks.get(zone.id) ?? 0) : 0;
      if (zone) ranks.set(zone.id, at + 1);
      pins.push({
        kind: "unit",
        id: u.id,
        ll: zone?.ll ?? u.ll,
        spec: unitPin(u, isSel("unit", u.id)),
        name: unitMarkerName(u, w),
        rank: zone ? PIN_RANK.onSite : PIN_RANK.unit,
        ...(zone ? { offset: onSiteSlot(at, count(zone.id)) } : {}),
      });
    }
  }

  // Santé : deux couches distinctes (militaire, civil) — le réseau civil compte
  // plus de cent établissements et se masque d'un seul interrupteur.
  for (const h of state.hospitals) {
    const kind = hospKind(h);
    if (!(kind === "mil" ? L.hospitals : L.hospitalsCiv)) continue;
    const rank = kind === "mil" ? PIN_RANK.hospMil : kind === "civ_univ" ? PIN_RANK.hospUniv : kind === "civ" ? PIN_RANK.hosp : PIN_RANK.hospReg;
    pins.push({ kind: "hosp", id: h.id, ll: h.ll, spec: healthPin(kind, h.nom, isSel("hosp", h.id)), name: hospMarkerName(h, w), rank });
  }
  if (L.field)
    for (const f of state.fieldHosps) pins.push({ kind: "field", id: f.nom, ll: fieldLL(f), spec: healthPin(f.kind, f.nom, isSel("field", f.nom)), name: fieldMarkerName(f, w), rank: PIN_RANK.field });

  if (L.shelters)
    for (const s of state.shelters) if (s.ll) pins.push({ kind: "shelter", id: s.id, ll: s.ll, spec: shelterPin(s, isSel("shelter", s.id)), name: shelterMarkerName(s, w), rank: PIN_RANK.shelter });
  if (L.morgues)
    for (const m of state.morgues) {
      // Une morgue mobile repliée n'est nulle part : elle ne se montre pas.
      if (!m.ll || (m.kind === "mobile" && !m.deployment)) continue;
      const side = sideOfMorgue(m, state.hospitals);
      pins.push({ kind: "morgue", id: m.id, ll: m.ll, spec: morguePin(m, side, isSel("morgue", m.id)), name: morgueMarkerName(m, side, w), rank: PIN_RANK.morgue });
    }

  // Les constats de dommages : plusieurs par douar, ils ne se montrent que de près ; un écran qui parle d'eux les montre de partout.
  if (L.damage)
    for (const d of state.damageBoard?.assessments ?? [])
      if (d.ll) pins.push({ kind: "damage", id: d.id, ll: [d.ll[0], d.ll[1]], spec: damagePin(d, isSel("damage", d.id)), name: damageTitle(d, state.modulesDict.conduite.damage), rank: PIN_RANK.damage + d.grade, minZoom: state.layersKept ? undefined : NAMES_MIN_ZOOM });

  // Postes d'opération (lot #12). En mode édition, le repère se saisit et se déplace.
  if (L.posts) {
    const edit = state.mapEdit;
    if (edit) suivrePointeur(rt, map);
    const ctx = { shelters: state.shelters, units: state.units, responsables: state.responsables };
    for (const p of state.posts) {
      const code = postCode(p.kind, state.dict);
      const caption = postCaption(p, ctx);
      pins.push({
        kind: "post",
        id: p.id,
        ll: p.ll,
        spec: postPin(code, POST_FILL[p.kind], caption, isSel("post", p.id)),
        name: postMarkerName(code, caption, w),
        rank: PIN_RANK.post,
        ...(edit ? { onDrop: (mk) => dropPost(rt, map, p.id, p.ll, mk) } : {}),
      });
    }
  }

  // Les convois en route que le compte voit, à leur position du moment.
  if (L.vehicles) for (const v of onTheRoad(state.movements)) pins.push({ kind: "veh", id: v.id, ll: v.position.ll, spec: convoyPin(v, isSel("veh", v.id)), name: vehMarkerName(v, w), rank: PIN_RANK.convoy });
  return pins;
}

export function syncMarkers(rt: MarkersRuntime, map: maplibregl.Map | null) {
  if (!map) return;
  rt.board.sync(map, "moyens", pinsToShow(rt, map));

  // Les trajets suivent la liste COURANTE : les mouvements arrivent après le
  // montage de la carte, et une liste vide n'en trace aucun.
  const routes = map.getSource("routes") as maplibregl.GeoJSONSource | undefined;
  routes?.setData(routesData());
  for (const id of ["routes-casing", "routes-line"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", useArgos.getState().layers.vehicles ? "visible" : "none");
  }
}

/**
 * Le trajet de chaque convoi en route, en GeoJSON : par l'itinéraire tracé
 * qu'il suit (ADR 0073). Sans itinéraire, la ligne relie le départ, sa position
 * du moment et la destination : elle ne dessine pas une route.
 */
function routesData(): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  return {
    type: "FeatureCollection",
    features: onTheRoad(useArgos.getState().movements).map((v) => ({
      type: "Feature" as const,
      properties: { id: v.id },
      geometry: { type: "LineString" as const, coordinates: v.road.length > 1 ? v.road : [v.origin.ll, v.position.ll, v.destination.ll] },
    })),
  };
}

/** Ligne des trajets de convois (appelée par setupStyle ; idempotente). */
export function setupRoutesLayer(map: maplibregl.Map): void {
  if (map.getSource("routes")) return;
  map.addSource("routes", { type: "geojson", data: routesData() });
  // Les convois se retirent vu de l'espace : leurs itinéraires aussi.
  const line = { type: "line", source: "routes", minzoom: MARKERS_MIN_ZOOM, layout: { "line-cap": "round", "line-join": "round" } } as const;
  map.addLayer({ ...line, id: "routes-casing", paint: { "line-color": MAP_PAPER, "line-width": 5, "line-opacity": 0.75 } });
  map.addLayer({ ...line, id: "routes-line", paint: { "line-color": PIN_COLOR.convoy, "line-width": 2.5, "line-opacity": 0.85 } });
}
