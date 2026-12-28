// ============================================================================
// IRIS — tableau de bord des Morgues : lectures pures du registre des corps
//
// Le registre dit chaque étape d'un corps : admis, en cours d'identification,
// identifié, restitué. Un dossier avance, il ne saute pas d'étape : un corps
// restitué a été identifié. L'entonnoir compte donc ceux qui ont ATTEINT une
// étape, et ceux qui y ATTENDENT.
// ============================================================================

import type { DviStatus, MortuaryRecord } from "@/lib/types";

export const SAMPLES = ["fingerprint", "dental", "dna"] as const;
export type Sample = (typeof SAMPLES)[number];

export interface FunnelStep {
  status: DviStatus;
  /** Corps arrivés jusqu'à cette étape, et part des corps admis (0–100). */
  reached: number;
  pct: number;
  /** Corps qui s'y trouvent en ce moment. */
  waiting: number;
}

const ORDER: readonly DviStatus[] = ["unidentified", "in_progress", "identified", "released"];

export function identificationFunnel(records: readonly MortuaryRecord[]): FunnelStep[] {
  const total = records.length;
  return ORDER.map((status, i) => {
    const reached = records.filter((r) => ORDER.indexOf(r.status) >= i).length;
    return { status, reached, pct: total > 0 ? Math.round((100 * reached) / total) : 0, waiting: records.filter((r) => r.status === status).length };
  });
}

export interface SampleCoverage {
  /** Corps présents dont l'identité n'est pas établie. */
  open: number;
  bySample: Record<Sample, number>;
  /** Aucun prélèvement : rien à comparer, l'identification ne peut pas avancer. */
  none: number;
}

/** Les prélèvements faits sur les corps qui restent à identifier. */
export function sampleCoverage(records: readonly MortuaryRecord[]): SampleCoverage {
  const open = records.filter((r) => r.status === "unidentified" || r.status === "in_progress");
  return {
    open: open.length,
    bySample: Object.fromEntries(SAMPLES.map((s) => [s, open.filter((r) => r.samples.includes(s)).length])) as Record<Sample, number>,
    none: open.filter((r) => r.samples.length === 0).length,
  };
}

/** Délai médian entre l'admission et l'identification, en heures ; `null` tant qu'aucun corps n'a été identifié. */
export function medianIdentification(records: readonly MortuaryRecord[]): { hours: number; cases: number } | null {
  const hours = records
    .filter((r) => r.identifiedAt)
    .map((r) => (Date.parse(r.identifiedAt!) - Date.parse(r.admittedAt)) / 3_600_000)
    .filter((h) => Number.isFinite(h) && h >= 0)
    .sort((a, b) => a - b);
  if (hours.length === 0) return null;
  const mid = Math.floor(hours.length / 2);
  const median = hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2;
  return { hours: Math.round(median), cases: hours.length };
}

/** Corps présents par incident d'origine, le plus lourd d'abord ; ceux d'aucun incident sous la clé vide. */
export function bodiesByIncident(records: readonly MortuaryRecord[]): { incidentId: string; present: number; open: number }[] {
  const map = new Map<string, { incidentId: string; present: number; open: number }>();
  for (const r of records) {
    if (r.status === "released") continue;
    const key = r.incidentId ?? "";
    const cur = map.get(key) ?? { incidentId: key, present: 0, open: 0 };
    cur.present += 1;
    if (r.status !== "identified") cur.open += 1;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => Number(!a.incidentId) - Number(!b.incidentId) || b.present - a.present || a.incidentId.localeCompare(b.incidentId));
}
