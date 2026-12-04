// ============================================================================
// lib/map/situation.ts — la situation nationale, vue de l'espace
//
// Sous le seuil des repères (`MARKERS_MIN_ZOOM`), le pays n'est qu'une tache
// de quelques dizaines de pixels : les repères opérationnels se retirent. À
// leur place, ce qui se lit encore à cette distance — le contour du pays,
// tracé à la couleur ET à l'épaisseur du niveau d'alerte national, et un point
// par incident actif, plus gros et plus rouge s'il est critique. La couleur
// n'est jamais seule : l'épaisseur et la taille portent la même information,
// et l'étiquette de situation de l'accueil l'écrit en toutes lettres.
//
// Fonctions pures : la couche (`components/map/layers/situation.ts`) et
// l'étiquette (`components/map/parts/SituationLabel.tsx`) les relisent.
// ============================================================================

import type { Incident } from "@/lib/types";
import { isActiveIncident } from "@/lib/derive";
import { incidentFill } from "@/lib/helpers";
import { ALERT_LEVEL_COLOR, MAP_INK } from "@/lib/map/palette";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import type { LngLat } from "@/lib/map/globe";

export type AlertLevel = 1 | 2 | 3 | 4;

/** Épaisseur du contour, en pixels, par niveau : plus le niveau monte, plus le trait pèse. */
export const OUTLINE_WIDTH: Record<AlertLevel, number> = { 1: 1.5, 2: 2, 3: 2.75, 4: 3.5 };

/** Liseré d'encre sous le contour : le détache de l'imagerie, claire ou sombre. */
export const OUTLINE_CASING = { color: MAP_INK, extra: 2, opacity: 0.55 } as const;

/** Rayon d'un point d'incident, en pixels, par gravité. */
export const DOT_RADIUS = { high: 4.5, medium: 3.25, low: 2.5 } as const;

/** Couleur et épaisseur du contour pour un niveau d'alerte. */
export function outlineStyle(level: AlertLevel): { color: string; width: number } {
  return { color: ALERT_LEVEL_COLOR[level], width: OUTLINE_WIDTH[level] };
}

/** Le contour national, en anneau fermé. */
export function moroccoOutline(): GeoJSON.Feature<GeoJSON.LineString> {
  const anneau = MOROCCO_POLY.map((p) => [p[0], p[1]]);
  const [a, z] = [anneau[0], anneau[anneau.length - 1]];
  if (a[0] !== z[0] || a[1] !== z[1]) anneau.push([a[0], a[1]]);
  return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: anneau } };
}

/** Incidents actifs et, parmi eux, critiques (gravité haute). */
export function situationCounts(incidents: readonly Incident[]): { active: number; critical: number } {
  let active = 0;
  let critical = 0;
  for (const i of incidents) {
    if (!isActiveIncident(i)) continue;
    active++;
    if (i.sev === "high") critical++;
  }
  return { active, critical };
}

/** Un point par incident actif localisé, les critiques dessinés en dernier (au-dessus). */
export function situationDots(incidents: readonly Incident[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const rang = { low: 0, medium: 1, high: 2 } as const;
  const actifs = incidents
    .filter((i) => isActiveIncident(i) && Array.isArray(i.ll) && Number.isFinite(i.ll[0]) && Number.isFinite(i.ll[1]))
    .slice()
    .sort((a, b) => rang[a.sev] - rang[b.sev]);
  return {
    type: "FeatureCollection",
    features: actifs.map((i) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [i.ll[0], i.ll[1]] },
      properties: { id: i.id, color: incidentFill(i.sev, false), r: DOT_RADIUS[i.sev] },
    })),
  };
}

/**
 * Point d'attache de l'étiquette de situation : la pointe nord du pays
 * (Tanger). L'étiquette se pose au-dessus, sur la Méditerranée, sans couvrir
 * le contour ni les points.
 */
export const SITUATION_ANCHOR: LngLat = [-5.8, 35.7];
