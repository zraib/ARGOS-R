// ============================================================================
// IRIS — lire une suite de séismes : le rythme, les lieux, les classes
// ============================================================================

import type { QuakeRow } from "@/lib/anticipation/vigilance";

const DAY = 86_400_000;

export const QUAKE_CLASSES = ["minor", "light", "strong"] as const;
export type QuakeClass = (typeof QUAKE_CLASSES)[number];
export const quakeClass = (mag: number): QuakeClass => (mag >= 4 ? "strong" : mag >= 3 ? "light" : "minor");

/** Par tranche de vingt-quatre heures avant `at`, de la plus ancienne à la plus récente. */
export function perDay(quakes: readonly Pick<QuakeRow, "time" | "mag">[], at: number, days: number): { end: number; counts: Record<QuakeClass, number> }[] {
  const out = Array.from({ length: days }, (_, i) => ({ end: at - (days - 1 - i) * DAY, counts: { minor: 0, light: 0, strong: 0 } }));
  for (const q of quakes) {
    const i = days - 1 - Math.floor((at - Date.parse(q.time)) / DAY);
    if (out[i]) out[i].counts[quakeClass(q.mag)] += 1;
  }
  return out;
}

/** Les sept derniers jours comparés à une semaine moyenne de la période. */
export function weekPace(quakes: readonly Pick<QuakeRow, "time">[], at: number, days: number): { week: number; average: number; swarm: boolean } {
  const week = quakes.filter((q) => at - Date.parse(q.time) <= 7 * DAY).length;
  const average = (quakes.length / days) * 7;
  // Sous une dizaine de séismes, un doublement ne dit rien.
  return { week, average, swarm: week >= 10 && week > 2 * average };
}

/** Par région la plus proche : combien, et le plus fort. */
export function perRegion(quakes: readonly Pick<QuakeRow, "region" | "mag">[]): { region: string; n: number; top: number }[] {
  const sums = new Map<string, { region: string; n: number; top: number }>();
  for (const q of quakes) {
    const held = sums.get(q.region) ?? { region: q.region, n: 0, top: 0 };
    sums.set(q.region, { region: q.region, n: held.n + 1, top: Math.max(held.top, q.mag) });
  }
  return [...sums.values()].sort((a, b) => b.n - a.n || b.top - a.top || a.region.localeCompare(b.region, "fr"));
}

/** Le séisme à lire d'abord : le plus ressenti, le plus fort à égalité. */
export const leadQuake = <Q extends Pick<QuakeRow, "intensity" | "mag">>(quakes: readonly Q[]): Q | null =>
  quakes.reduce<Q | null>((a, b) => (!a || b.intensity > a.intensity || (b.intensity === a.intensity && b.mag > a.mag) ? b : a), null);
