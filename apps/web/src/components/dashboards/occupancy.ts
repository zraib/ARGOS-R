// ============================================================================
// IRIS — courbes d'occupation : une capacité, une teinte, un trait
//
// Partagé par l'accueil de Capacité, Hospinet et les Abris : les lits ont la
// même couleur et les mêmes tirets partout.
// ============================================================================

import { SERIE, SERIE_CAPACITE } from "@/components/charts/palette";
import type { TrendSeries } from "@/components/charts/TrendChart";
import { change, occupancyOf, pick, type LoadKey, type Reading } from "@/lib/dashboards/history";

const STYLE: Record<LoadKey, { color: string; dash?: string }> = {
  beds: { color: SERIE_CAPACITE.beds },
  icu: { color: SERIE_CAPACITE.icu, dash: "7 3" },
  shelters: { color: SERIE_CAPACITE.shelters, dash: "2 3" },
  morgues: { color: SERIE_CAPACITE.morgues, dash: "10 3 2 3" },
  field: { color: SERIE.neutre, dash: "4 4" },
};

export function occupancySeries(readings: readonly Reading[], keys: readonly LoadKey[], labels: Record<LoadKey, string>): TrendSeries[] {
  return keys.map((key) => ({ key, label: labels[key], ...STYLE[key], values: pick(readings, (r) => occupancyOf(r[key])) }));
}

/** Les écarts d'occupation sur 24 h, en points, pour les capacités lisibles. */
export function occupancyChanges(readings: readonly Reading[], keys: readonly LoadKey[]): { key: LoadKey; points: number }[] {
  return keys.flatMap((key) => {
    const points = change(readings, 24, (r) => occupancyOf(r[key]));
    return points === null ? [] : [{ key, points: Math.round(points) }];
  });
}
