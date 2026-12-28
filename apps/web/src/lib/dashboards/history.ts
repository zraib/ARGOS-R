// ============================================================================
// IRIS — lecture des relevés de capacité (ADR 0037), pure
//
// De la suite de relevés rendue par `GET /capacity/history` aux séries d'une
// courbe : l'heure de chaque point, un taux quand la capacité est connue, et
// l'écart avec un moment passé. Une série que le compte ne lit pas est
// absente des relevés : la fonction rend `null`, l'écran se tait.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { Incident } from "@/lib/types";

type Schemas = components["schemas"];
export type CapacityHistory = Schemas["CapacityHistoryView"];
export type Reading = Schemas["ReadableReading"];
export type LoadKey = "beds" | "icu" | "field" | "shelters" | "morgues";

/** Durées proposées à l'écran, en heures. */
export const HISTORY_SPANS = [24, 72, 168, 336] as const;
export type HistorySpan = (typeof HISTORY_SPANS)[number];

export const timesOf = (readings: readonly Reading[]): number[] => readings.map((r) => Date.parse(r.at));

/** Une série quelconque, point par point ; `null` là où elle manque. */
export const pick = (readings: readonly Reading[], get: (r: Reading) => number | null | undefined): (number | null)[] => readings.map((r) => get(r) ?? null);

/** Le taux d'occupation d'une capacité, en points ; `null` tant qu'il n'y a aucune place (abris pas encore ouverts). */
export function occupancyOf(load: { total: number; used: number } | undefined): number | null {
  return load && load.total > 0 ? (100 * load.used) / load.total : null;
}

/** Le relevé le plus proche d'il y a `hours` heures ; `null` si les relevés ne remontent pas à la moitié de ce temps. */
export function readingAgo(readings: readonly Reading[], hours: number): Reading | null {
  if (readings.length < 2) return null;
  const end = Date.parse(readings[readings.length - 1].at);
  const target = end - hours * 3_600_000;
  let best = readings[0];
  for (const r of readings) if (Math.abs(Date.parse(r.at) - target) < Math.abs(Date.parse(best.at) - target)) best = r;
  return end - Date.parse(best.at) >= (hours * 3_600_000) / 2 ? best : null;
}

/** L'écart d'une valeur entre il y a `hours` heures et maintenant ; `null` sans point de comparaison. */
export function change(readings: readonly Reading[], hours: number, get: (r: Reading) => number | null | undefined): number | null {
  const before = readingAgo(readings, hours);
  const last = readings[readings.length - 1];
  const [a, b] = [before ? get(before) : null, last ? get(last) : null];
  return a === null || a === undefined || b === null || b === undefined ? null : b - a;
}

/** Au plus `max` points régulièrement espacés, le premier et le dernier toujours : une petite courbe, un tableau. */
export function sample<T>(list: readonly T[], max: number): T[] {
  if (list.length <= max) return [...list];
  return Array.from({ length: max }, (_, i) => list[Math.round((i * (list.length - 1)) / (max - 1))]);
}

/** Les incidents déclarés dans la période : ce sont eux qui expliquent une courbe. Tous, dans l'ordre du temps ; la courbe réunit ceux qui se touchent. */
export function incidentMarks(incidents: readonly Pick<Incident, "titre" | "createdAt">[], from: number): { t: number; label: string }[] {
  return incidents
    .map((i) => ({ t: i.createdAt ? Date.parse(i.createdAt) : NaN, label: i.titre }))
    .filter((k) => Number.isFinite(k.t) && k.t >= from)
    .sort((a, b) => a.t - b.t);
}
