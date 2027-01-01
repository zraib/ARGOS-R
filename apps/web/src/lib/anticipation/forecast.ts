// ============================================================================
// IRIS — lire la prévision d'une région
//
// Le serveur rend les valeurs de chaque province, jour par jour, et ses seuils.
// Ici, de quoi les dessiner : le niveau d'une valeur, les bandes d'un axe, et
// par quelle mesure commencer. Aucun seuil n'est réécrit.
// ============================================================================

import type { Level, RegionForecastView } from "@/lib/anticipation/vigilance";

/** Trois seuils montants, ou descendants (`falling`) ; un oued peut ne pas avoir de seuil rouge. */
export interface Steps {
  yellow: number;
  orange: number;
  red: number | null;
  falling?: boolean;
}
export type ProvinceForecast = RegionForecastView["provinces"][number];
export type River = RegionForecastView["rivers"][number];

/** Les mesures d'une province, dans l'ordre des onglets. */
export const FORECAST_MEASURES = ["rain", "gust", "tmax", "tmin", "snow"] as const;
export type ForecastMeasure = (typeof FORECAST_MEASURES)[number];

/** Le niveau d'une valeur ; `falling` : c'est la baisse qui alerte (le froid). */
export function stepLevel(value: number, steps: Steps): Level {
  const past = (limit: number | null) => limit !== null && (steps.falling ? value <= limit : value >= limit);
  return past(steps.red) ? 4 : past(steps.orange) ? 3 : past(steps.yellow) ? 2 : 1;
}

/** La valeur la plus sévère d'une suite ; `null` quand la source n'en a donné aucune. */
export function severest(values: readonly (number | null)[], steps: Steps): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length === 0 ? null : steps.falling ? Math.min(...known) : Math.max(...known);
}

export interface MeasureRow {
  province: string;
  values: (number | null)[];
  peak: number;
  /** Rang du jour de pointe. */
  day: number;
}

/** Les provinces, de la plus touchée à la moins touchée pour cette mesure ; une province sans valeur n'est pas classée. */
export function byMeasure(provinces: readonly ProvinceForecast[], measure: ForecastMeasure, steps: Steps): MeasureRow[] {
  return provinces
    .flatMap((p) => {
      const values = p.days.map((d) => d[measure]);
      const peak = severest(values, steps);
      return peak === null ? [] : [{ province: p.province, values, peak, day: values.indexOf(peak) }];
    })
    .sort((a, b) => (steps.falling ? a.peak - b.peak : b.peak - a.peak) || a.province.localeCompare(b.province));
}

/** La mesure la plus parlante d'une région : celle qui monte le plus haut en vigilance, la pluie à égalité. */
export function leadMeasure(view: Pick<RegionForecastView, "provinces" | "thresholds">): ForecastMeasure {
  const level = (m: ForecastMeasure) => {
    const steps = view.thresholds[m];
    return Math.max(1, ...byMeasure(view.provinces, m, steps).map((r) => stepLevel(r.peak, steps)));
  };
  return [...FORECAST_MEASURES].sort((a, b) => level(b) - level(a))[0];
}

export interface Band {
  from: number;
  to: number;
  level: Level;
}

/**
 * L'axe d'une mesure et ses bandes de vigilance. Le premier seuil est toujours
 * dans le cadre : une semaine calme se voit loin dessous, pas collée en haut.
 */
export function bands(values: readonly (number | null)[], steps: Steps | null, zero: boolean): { lo: number; hi: number; bands: Band[] } {
  const seen = [...values.filter((v): v is number => v !== null), ...(steps ? [steps.yellow] : [])];
  if (seen.length === 0) return { lo: 0, hi: 1, bands: [] };
  const span = Math.max(...seen) - Math.min(...seen);
  const pad = Math.max(1, span * 0.08);
  const lo = zero ? 0 : Math.floor(Math.min(...seen) - pad);
  const hi = Math.ceil(Math.max(...seen) + pad);
  if (!steps) return { lo, hi, bands: [] };
  const red = steps.red ?? (steps.falling ? -Infinity : Infinity);
  const cut = (v: number) => Math.min(hi, Math.max(lo, v));
  const edges = steps.falling ? [lo, red, steps.orange, steps.yellow, hi] : [lo, steps.yellow, steps.orange, red, hi];
  const levels: Level[] = steps.falling ? [4, 3, 2, 1] : [1, 2, 3, 4];
  return { lo, hi, bands: levels.map((level, i) => ({ level, from: cut(edges[i]), to: cut(edges[i + 1]) })).filter((b) => b.to > b.from) };
}

/** Les cours d'eau, du plus menaçant au plus calme. */
export const byThreat = (rivers: readonly River[]): River[] =>
  [...rivers].sort((a, b) => (peakOf(b)?.level ?? 0) - (peakOf(a)?.level ?? 0) || fill(b) - fill(a) || a.site.localeCompare(b.site));

/** La part du seuil jaune atteinte au plus haut ; 0 sans seuil. */
const fill = (r: River): number => (r.steps ? (peakOf(r)?.value ?? 0) / r.steps.yellow : 0);

/** Le jour le plus haut d'un cours d'eau. */
export const peakOf = (r: River): River["days"][number] | null => r.days.reduce<River["days"][number] | null>((a, b) => (!a || b.value > a.value ? b : a), null);
