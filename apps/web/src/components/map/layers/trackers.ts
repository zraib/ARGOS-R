// ============================================================================
// components/map/layers/trackers.ts — les moyens suivis au sol (ADR 0067)
//
// Un boîtier ou un téléphone, à la dernière position reçue, jamais à une
// position devinée : entre deux relevés le repère reste où il est. La flèche
// porte le dernier cap ; passé un quart d'heure elle s'estompe. Le moyen
// choisi montre d'où il vient. Ces repères sont un lot à part du registre de la
// carte : ils bougent sans que le reste soit relu.
// ============================================================================

import type maplibregl from "maplibre-gl";
import { tpl } from "@/lib/i18n/format";
import { PIN_RANK, trackPin } from "@/lib/map/markers";
import { MAP_PAPER } from "@/lib/map/palette";
import { PIN_COLOR } from "@/lib/map/pins";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import type { SuiviDict } from "@/lib/i18n/areas/suivi.fr";
import { motionOf, onMap, trackedName, type Located, type Tracker } from "@/lib/tracking/tracker";
import type { PinBoard } from "./pinBoard";

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Le chemin parcouru par le moyen choisi (appelée par setupStyle ; idempotente). */
export function setupTrackerLayers(map: maplibregl.Map): void {
  if (map.getSource("tracker-trail")) return;
  map.addSource("tracker-trail", { type: "geojson", data: VIDE });
  const line = { type: "line", source: "tracker-trail", minzoom: MARKERS_MIN_ZOOM, layout: { "line-cap": "round", "line-join": "round" } } as const;
  map.addLayer({ ...line, id: "tracker-trail-casing", paint: { "line-color": MAP_PAPER, "line-opacity": 0.9, "line-width": 6 } });
  map.addLayer({ ...line, id: "tracker-trail-line", paint: { "line-color": PIN_COLOR.military, "line-width": 3.5 } });
}

/**
 * Place, déplace ou retire chaque moyen suivi ; `selected` montre son chemin.
 * `convoys` : les véhicules que leur convoi dessine déjà, et où.
 */
export function applyTrackers(
  board: PinBoard,
  map: maplibregl.Map | null,
  trackers: readonly Tracker[],
  on: boolean,
  selected: string | null,
  convoys: ReadonlyMap<string, readonly [number, number]>,
  d: SuiviDict,
): void {
  if (!map) return;
  const now = Date.now();
  const drawn = (t: Located) => {
    const at = t.target?.kind === "vehicle" && t.id !== selected ? convoys.get(t.target.id) : undefined;
    return !!at && at[0] === t.last.ll[0] && at[1] === t.last.ll[1];
  };
  const shown = on ? trackers.filter((t) => onMap(t, now)).filter((t) => !drawn(t)) : [];
  board.sync(
    map,
    "suivis",
    shown.map((t) => {
      const motion = motionOf(t, now);
      return {
        kind: "track",
        id: t.id,
        ll: t.last.ll,
        spec: trackPin({ label: trackedName(t), civil: t.side === "civil", old: motion === "old", headingDeg: t.last.headingDeg }, t.id === selected),
        name: tpl(d.mk, { nom: trackedName(t), etat: d.state[motion].toLocaleLowerCase() }),
        rank: PIN_RANK.track,
      };
    }),
  );

  const trail = map.getSource("tracker-trail") as maplibregl.GeoJSONSource | undefined;
  const path = shown.find((t) => t.id === selected)?.trail.map((p) => p.ll) ?? [];
  trail?.setData(path.length < 2 ? VIDE : { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: path } });
}
