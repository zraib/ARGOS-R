// ============================================================================
// components/map/layers/markers.ts — marqueurs DOM (unités, hôpitaux, hôpitaux
// de campagne, incidents, convois) et trajets des convois en route.
//
// Les marqueurs sont reconstruits en bloc à chaque changement de données ou de
// couche. Un convoi est posé à la position que le serveur lui donne (boîtier,
// point de situation, ou estimation à l'heure) ; il bouge quand les mouvements
// sont relus, toutes les 20 s tant que la couche est affichée, pas entre deux
// lectures (ADR 0028, 0067).
// ============================================================================

import maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { onSiteOf } from "@/lib/engagements";
import { hospKind } from "@/lib/hospitals";
import {
  fieldLL,
  fieldMarkerHTML,
  fieldMarkerName,
  hospMarkerHTML,
  hospMarkerName,
  incMarkerHTML,
  incidentMarkerName,
  postMarkerHTML,
  postMarkerName,
  unitMarkerHTML,
  unitMarkerName,
  vehMarkerHTML,
  vehMarkerName,
  type MarkerWording,
} from "@/lib/map/markers";
import { POST_FILL, postCaption, postCode } from "@/lib/posts";
import { MAP_GOLD } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import { lngLatOnPlanet } from "@/components/map/parts/surface";
import { onTheRoad } from "@/lib/transport";
import type { MarkerKind } from "@/lib/types";

export class MarkersRuntime {
  markers: maplibregl.Marker[] = [];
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

/** Classe des repères opérationnels : masqués vus de l'espace (`globe.css`, `MARKERS_MIN_ZOOM`). */
export const OPERATIONAL_MARKER_CLASS = "carte-repere";

export function mkEl(html: string, kind: MarkerKind, id: string) {
  const el = document.createElement("div");
  el.className = OPERATIONAL_MARKER_CLASS;
  el.innerHTML = html;
  el.style.cursor = "pointer";
  // Marqueurs agrandis (lisibilité console/terrain) sans casser l'ancrage :
  // on met à l'échelle le contenu, pas l'élément positionné par MapLibre.
  const inner = el.firstElementChild as HTMLElement | null;
  if (inner) inner.style.transform = "scale(1.4)";
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    useArgos.getState().select(kind, id);
  });
  return el;
}

/**
 * Nomme un repère pour les lecteurs d'écran : une image, avec son nom. À
 * appeler APRÈS `addTo` — MapLibre y écrit son propre nom, le même pour tous
 * les repères.
 */
export function nameMarker(mk: maplibregl.Marker, nom: string): void {
  const el = mk.getElement();
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", nom);
}

/** Les dictionnaires courants, pour nommer les repères dans la langue de l'écran. */
export function markerWording(): MarkerWording {
  const st = useArgos.getState();
  return { t: st.dict, c: st.modulesDict.carte, sante: st.modulesDict.sante, moyens: st.modulesDict.moyens };
}

/** Décalage à l'écran, en pixels : huit places autour d'un repère, puis un cercle plus large. */
export function around(rank: number): [number, number] {
  const angle = (rank % 8) * (Math.PI / 4) - Math.PI / 2;
  const radius = 58 + 40 * Math.floor(rank / 8);
  return [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)];
}

export function syncMarkers(rt: MarkersRuntime, map: maplibregl.Map | null) {
  if (!map) return;
  const state = useArgos.getState();
  const L = state.layers;
  const sm = state.selMarker;
  const w = markerWording();
  const isSel = (kind: MarkerKind, id: string) => !!sm && sm.kind === kind && sm.id === id;

  rt.markers.forEach((m) => m.remove());
  rt.markers = [];

  const add = (ll: [number, number], el: HTMLElement, nom: string, offset?: [number, number]) => {
    const mk = new maplibregl.Marker({ element: el, offset }).setLngLat(ll).addTo(map);
    nameMarker(mk, nom);
    rt.markers.push(mk);
  };

  if (L.units) {
    // Une unité arrivée sur zone se lit là où elle est, rangée autour du repère de son opération.
    const arrivees = new Map<string, number>();
    state.units.forEach((u) => {
      const zone = state.incidents.find((i) => i.id === onSiteOf(u.id, state.engagements));
      const rang = zone ? (arrivees.get(zone.id) ?? 0) : 0;
      if (zone) arrivees.set(zone.id, rang + 1);
      add(zone?.ll ?? u.ll, mkEl(unitMarkerHTML(u, isSel("unit", u.id)), "unit", u.id), unitMarkerName(u, w), zone && around(rang));
    });
  }
  // Santé : deux couches distinctes (militaire / civil) — le réseau civil
  // compte plus de cent établissements et se masque d'un seul interrupteur.
  // Le civil est posé d'abord pour que les hôpitaux militaires, réseau de
  // commandement, restent au-dessus dans les villes où les deux coexistent.
  const hosps = useArgos.getState().hospitals;
  const addHosp = (h: (typeof hosps)[number]) => add(h.ll, mkEl(hospMarkerHTML(h, isSel("hosp", h.id), w), "hosp", h.id), hospMarkerName(h, w));
  if (L.hospitalsCiv) hosps.filter((h) => hospKind(h) !== "mil").forEach(addHosp);
  if (L.hospitals) hosps.filter((h) => hospKind(h) === "mil").forEach(addHosp);
  if (L.field) state.fieldHosps.forEach((f) => add(fieldLL(f), mkEl(fieldMarkerHTML(f, isSel("field", f.nom), w), "field", f.nom), fieldMarkerName(f, w)));
  if (L.incidents) state.incidents.forEach((i) => add(i.ll, mkEl(incMarkerHTML(i, isSel("inc", i.id)), "inc", i.id), incidentMarkerName(i, w)));

  // Postes d'opération (lot #12). En mode édition, le marqueur se saisit et se
  // déplace ; lâché, il écrit sa nouvelle position. Hors mode, il se lit.
  if (L.posts) {
    const edit = state.mapEdit;
    const ctx = { shelters: state.shelters, units: state.units, responsables: state.responsables };
    state.posts.forEach((p) => {
      const code = postCode(p.kind, state.dict);
      const caption = postCaption(p, ctx);
      const el = mkEl(postMarkerHTML(code, POST_FILL[p.kind], isSel("post", p.id), caption), "post", p.id);
      el.style.cursor = edit ? "grab" : "pointer";
      const mk = new maplibregl.Marker({ element: el, draggable: edit }).setLngLat(p.ll).addTo(map);
      nameMarker(mk, postMarkerName(code, caption, w));
      if (edit) {
        suivrePointeur(rt, map);
        mk.on("dragend", () => {
          // Lâché dans l'espace : le poste revient à sa place, rien n'est écrit.
          const ptr = rt.pointeur;
          if (ptr && !lngLatOnPlanet(map, ptr.x, ptr.y)) {
            mk.setLngLat(p.ll);
            return;
          }
          const { lng, lat } = mk.getLngLat();
          void useArgos.getState().movePost(p.id, [lng, lat]).then((ecrit) => {
            if (!ecrit) useArgos.getState().showToast(useArgos.getState().dict.toast_fail);
          });
        });
      }
      rt.markers.push(mk);
    });
  }

  if (L.vehicles) {
    // Les convois en route que le compte voit, à leur position du moment.
    onTheRoad(useArgos.getState().movements).forEach((v) => {
      const el = mkEl(vehMarkerHTML(v, isSel("veh", v.id)), "veh", v.id);
      const mk = new maplibregl.Marker({ element: el }).setLngLat(v.position.ll).addTo(map);
      nameMarker(mk, vehMarkerName(v, w));
      rt.markers.push(mk);
    });
  }

  // Les aéronefs ne passent PAS par cette reconstruction : ils bougent en
  // continu, alors que `syncMarkers` détruit et recrée l'intégralité des
  // marqueurs (unités, centaines d'hôpitaux, incidents). Les rebâtir à chaque
  // rafraîchissement de position ferait clignoter toute la carte. Ils ont leur
  // propre registre, déplacé par `setLngLat`. Voir l'effet « suivi aérien ».

  // Les trajets suivent la liste COURANTE : les mouvements arrivent après le
  // montage de la carte, et une liste vide n'en trace aucun.
  const routes = map.getSource("routes") as maplibregl.GeoJSONSource | undefined;
  routes?.setData(routesData());
  if (map.getLayer("routes-line")) {
    map.setLayoutProperty("routes-line", "visibility", L.vehicles ? "visible" : "none");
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
    if (!map.getSource("routes")) {
      map.addSource("routes", { type: "geojson", data: routesData() });
      map.addLayer({
        id: "routes-line",
        type: "line",
        source: "routes",
        // Les convois se retirent vu de l'espace : leurs itinéraires aussi.
        minzoom: MARKERS_MIN_ZOOM,
        paint: { "line-color": MAP_GOLD, "line-width": 4.5, "line-dasharray": [2, 2], "line-opacity": 0.95 },
      });
    }
}
