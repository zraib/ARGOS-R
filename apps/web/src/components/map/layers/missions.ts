// ============================================================================
// components/map/layers/missions.ts — les ordres en cours sur la carte
// (ADR 0007, P1-c) : un trait de l'unité engagée vers son incident, coloré par
// état, plein quand l'ordre est accepté, tireté tant qu'il attend.
// Code déplacé verbatim depuis MapCanvas.tsx (R-7).
// ============================================================================

import maplibregl from "maplibre-gl";
import { onSiteOf } from "@/lib/engagements";
import { useArgos } from "@/lib/store";
import { MAP_GOLD, MAP_STATE } from "@/lib/map/palette";
import { MARKERS_MIN_ZOOM } from "@/lib/map/globe";

/**
 * Trace les ordres ouverts que ce compte lit, qu'il les ait donnés ou non : un
 * segment de l'unité engagée vers son incident, tant qu'elle n'y est pas : une
 * fois sur zone, son repère est à côté de celui de l'incident. Une tâche ou une
 * demande de moyen n'ont pas de trajet d'unité à montrer.
 *
 * Le filtre par incident sélectionné n'est PAS appliqué ici : à l'échelle
 * nationale, voir tous les ordres est précisément l'intérêt. C'est la
 * sélection d'un incident qui met les autres en retrait (opacité), pas qui
 * les efface.
 */
export function applyMissions(map: maplibregl.Map | null) {
  if (!map) return;
  const src = map.getSource("missions") as maplibregl.GeoJSONSource | undefined;
  if (!src) return;
  const st = useArgos.getState();
  const features = st.engagements.flatMap((e) => {
    const unit = st.units.find((u) => u.id === e.unitId);
    const inc = st.incidents.find((i) => i.id === e.incidentId);
    if (!unit?.ll || !inc?.ll || onSiteOf(e.unitId, st.engagements)) return [];
    return [{
      type: "Feature" as const,
      properties: { id: e.id, state: e.state, incidentId: e.incidentId },
      geometry: { type: "LineString" as const, coordinates: [unit.ll, inc.ll] },
    }];
  });
  src.setData({ type: "FeatureCollection", features });

  // L'interrupteur de l'arbre des couches éteint les deux couches d'un coup.
  const vis = st.layers.missions ? "visible" : "none";
  for (const id of ["missions-line", "missions-line-pending"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
  }
}

/** Pose les couches (appelée par setupStyle ; idempotente). */
export function setupMissionLayers(map: maplibregl.Map): void {
    // Ordres en cours (ADR 0007, P1-c) : un trait de l'unité vers
    // l'incident pour chaque ordre en cours, coloré par état. La carte cesse
    // d'être une photographie des positions pour devenir le THÉÂTRE de ce
    // qui se joue : qui a été appelé, qui a répondu, qui roule.
    if (!map.getSource("missions")) {
      map.addSource("missions", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const stateColor: maplibregl.ExpressionSpecification = [
        "match", ["get", "state"],
        "issued", MAP_GOLD,              // émis — personne n'a encore répondu
        "accepted", MAP_STATE.info,      // accusé réception
        "in_progress", MAP_STATE.ok,     // en route
        MAP_STATE.neutral,
      ];
      // Trait plein pour un ordre accepté, tireté tant qu'il
      // attend : l'œil distingue l'engagement réel de l'appel sans réponse
      // AVANT de lire une couleur (utile en vision nocturne, et pour les
      // opérateurs daltoniens).
      map.addLayer({
        id: "missions-line",
        type: "line",
        source: "missions",
        // Comme les repères qu'ils relient, les ordres se retirent vu de l'espace.
        minzoom: MARKERS_MIN_ZOOM,
        filter: ["!=", ["get", "state"], "issued"],
        paint: { "line-color": stateColor, "line-width": 3, "line-opacity": 0.9 },
      });
      map.addLayer({
        id: "missions-line-pending",
        type: "line",
        source: "missions",
        minzoom: MARKERS_MIN_ZOOM,
        filter: ["==", ["get", "state"], "issued"],
        paint: { "line-color": stateColor, "line-width": 2.5, "line-dasharray": [1.5, 1.5], "line-opacity": 0.85 },
      });
      applyMissions(map); // un ordre déjà chargé survit au changement de fond
    }
}
