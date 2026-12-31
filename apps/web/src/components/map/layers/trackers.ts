// ============================================================================
// components/map/layers/trackers.ts — les moyens suivis au sol (ADR 0067)
//
// Un boîtier ou un téléphone, à la dernière position reçue, jamais à une
// position devinée : entre deux relevés le repère reste où il est. La flèche
// porte le dernier cap ; passé un quart d'heure elle devient grise. Le moyen
// choisi montre d'où il vient. Comme les aéronefs, ces repères ont leur propre
// registre : ils bougent sans que toute la carte soit reconstruite.
// ============================================================================

import maplibregl from "maplibre-gl";
import { tpl } from "@/lib/i18n/format";
import { trackMarkerHTML } from "@/lib/map/markers";
import { MAP_GOLD, MAP_INK } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";
import type { SuiviDict } from "@/lib/i18n/areas/suivi.fr";
import { motionOf, onMap, trackedName, type Located, type Tracker } from "@/lib/tracking/tracker";
import { mkEl, nameMarker } from "./markers";

export type TrackersRegistry = Map<string, { mk: maplibregl.Marker; el: HTMLElement; html: string; nom: string }>;

const VIDE: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Le chemin parcouru par le moyen choisi (appelée par setupStyle ; idempotente). */
export function setupTrackerLayers(map: maplibregl.Map): void {
  if (map.getSource("tracker-trail")) return;
  map.addSource("tracker-trail", { type: "geojson", data: VIDE });
  const line = { type: "line", source: "tracker-trail", minzoom: MARKERS_MIN_ZOOM, layout: { "line-cap": "round", "line-join": "round" } } as const;
  map.addLayer({ ...line, id: "tracker-trail-casing", paint: { "line-color": MAP_INK, "line-opacity": 0.6, "line-width": 5.5 } });
  map.addLayer({ ...line, id: "tracker-trail-line", paint: { "line-color": MAP_GOLD, "line-width": 3 } });
}

/**
 * Place, déplace ou retire chaque moyen suivi ; `selected` montre son chemin.
 * `convoys` : les véhicules que leur convoi dessine déjà, et où.
 */
export function applyTrackers(
  registry: TrackersRegistry,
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
  const vus = new Set(shown.map((t) => t.id));
  registry.forEach((e, id) => {
    if (vus.has(id)) return;
    e.mk.remove();
    registry.delete(id);
  });

  for (const t of shown) {
    let entry = registry.get(t.id);
    if (!entry) {
      const el = mkEl("", "track", t.id);
      entry = { mk: new maplibregl.Marker({ element: el }).setLngLat(t.last.ll).addTo(map), el, html: "", nom: "" };
      registry.set(t.id, entry);
    }
    const motion = motionOf(t, now);
    // Une unité garde sous sa flèche le numéro qu'elle porte déjà à sa garnison ; son nom se lit au survol et dans la fiche.
    const nom = tpl(d.mk, { nom: trackedName(t), etat: d.state[motion].toLocaleLowerCase() });
    if (nom !== entry.nom) {
      nameMarker(entry.mk, nom);
      entry.el.title = nom;
      entry.nom = nom;
    }
    const html = trackMarkerHTML({ label: t.target?.kind === "unit" ? t.target.id : trackedName(t), civil: t.side === "civil", old: motion === "old", headingDeg: t.last.headingDeg }, t.id === selected);
    if (html !== entry.html) {
      entry.el.innerHTML = html;
      // `mkEl` agrandit le contenu à la création ; réécrit, il faut l'agrandir de nouveau.
      const inner = entry.el.firstElementChild as HTMLElement | null;
      if (inner) inner.style.transform = "scale(1.4)";
      entry.html = html;
    }
    entry.mk.setLngLat(t.last.ll);
  }

  const trail = map.getSource("tracker-trail") as maplibregl.GeoJSONSource | undefined;
  const path = shown.find((t) => t.id === selected)?.trail.map((p) => p.ll) ?? [];
  trail?.setData(path.length < 2 ? VIDE : { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: path } });
}
