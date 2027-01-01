// ============================================================================
// IRIS — le retour d'expérience, lu pour l'écran (ADR 0085)
//
// Fonctions pures sur la réponse de `GET /analytics`. Le serveur compte ; ici on
// en tire ce qui prépare la suite : l'étape à raccourcir, l'aléa qui revient sans
// plan, le mois qui approche, les heures où l'alerte tombe, la relève à prévoir.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { HAZARDS_OF_TYPE, coversRegion, type Plan, type PlanHazard } from "@/lib/plans";

export type Review = components["schemas"]["AnalyticsView"];
export type OperationReview = Review["reviews"][number];
export type StepKey = Review["steps"][number]["key"];

/** Le parcours de l'unité, puis celui du blessé. */
export const LANES = {
  unit: ["alert_accept", "accept_depart", "depart_onsite"],
  care: ["triage_evac", "evac_admit"],
} as const satisfies Record<string, readonly StepKey[]>;

/** À partir de tant de mesures, « neuf fois sur dix » veut dire quelque chose ; en dessous, on dit le plus long. */
export const ENOUGH = 10;

/** Une durée telle qu'on la dit : « 42 min », « 3 h 20 », « 2 jours ». */
export function durationParts(minutes: number): { unit: "m" | "h" | "hm" | "d"; n: number; m: number } {
  const total = Math.round(minutes);
  if (total < 90) return { unit: "m", n: total, m: 0 };
  if (total < 48 * 60) {
    const [h, m] = [Math.floor(total / 60), total % 60];
    // Passé quelques heures, la minute n'apprend plus rien.
    return m === 0 || h >= 10 ? { unit: "h", n: Math.round(total / 60), m: 0 } : { unit: "hm", n: h, m };
  }
  return { unit: "d", n: Math.round(total / 1440), m: 0 };
}

/** L'étape qui prend le plus de temps dans le parcours d'une unité. */
export function slowestStep(steps: Review["steps"]): Review["steps"][number] | null {
  return steps.filter((s) => (LANES.unit as readonly string[]).includes(s.key)).reduce<Review["steps"][number] | null>((top, s) => (!top || s.median > top.median ? s : top), null);
}

// --- Ce qui revient

/** Colonnes de la matrice : au-delà, les natures rares se rangent ensemble. */
const MATRIX_TYPES = 8;
export const OTHER = "*";

export interface RecurringMatrix {
  types: string[];
  rows: { region: string; total: number; cells: { operations: number; last: string; type: string }[] }[];
}

/** Régions et natures, les plus touchées d'abord. */
export function recurringMatrix(list: Review["recurring"]): RecurringMatrix {
  const total = (key: "region" | "type") => {
    const out = new Map<string, number>();
    for (const r of list) out.set(r[key], (out.get(r[key]) ?? 0) + r.operations);
    return [...out].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  };
  const all = total("type").map(([type]) => type);
  const shown = all.length > MATRIX_TYPES ? all.slice(0, MATRIX_TYPES - 1) : all;
  const types = shown.length < all.length ? [...shown, OTHER] : shown;
  return {
    types,
    rows: total("region").map(([region, sum]) => ({
      region,
      total: sum,
      cells: types.map((type) => {
        const here = list.filter((r) => r.region === region && (type === OTHER ? !shown.includes(r.type) : r.type === type));
        return { type, operations: here.reduce((s, r) => s + r.operations, 0), last: here.map((r) => r.last).sort().at(-1) ?? "" };
      }),
    })),
  };
}

/** Un aléa revenu au moins deux fois dans une région où aucun plan en vigueur ne le couvre. */
export interface RecurringGap {
  region: string;
  hazard: PlanHazard;
  operations: number;
  last: string;
}

export function recurringGaps(list: Review["recurring"], plans: readonly Pick<Plan, "status" | "hazards" | "national" | "regions">[]): RecurringGap[] {
  const gaps = new Map<string, RecurringGap>();
  for (const r of list) {
    const hazards = HAZARDS_OF_TYPE[r.type] ?? [];
    if (hazards.length === 0) continue;
    if (plans.some((p) => p.status === "active" && coversRegion(p, r.region) && p.hazards.some((h) => hazards.includes(h)))) continue;
    // Accident industriel et incident NRBC appellent le même plan : ils se comptent ensemble.
    const key = `${r.region} ${hazards[0]}`;
    const known = gaps.get(key);
    gaps.set(key, { region: r.region, hazard: hazards[0], operations: (known?.operations ?? 0) + r.operations, last: known && known.last > r.last ? known.last : r.last });
  }
  return [...gaps.values()].filter((g) => g.operations > 1).sort((a, b) => b.operations - a.operations || b.last.localeCompare(a.last));
}

// --- Quand

/** Les natures, par famille : une couleur chacune. Un type ajouté par la station se range dans « autres ». */
export const FAMILIES = ["water", "fire", "cold", "accident", "other"] as const;
export type Family = (typeof FAMILIES)[number];
const FAMILY_OF: Readonly<Record<string, Family>> = {
  flood: "water", storm: "water", landslide: "water", tsunami: "water",
  wildfire: "fire", drought: "fire",
  coldwave: "cold",
  industrial: "accident", nrbc: "accident", road_accident: "accident", maritime: "accident",
};
export const familyOf = (type: string): Family => FAMILY_OF[type] ?? "other";

export type ByFamily = Record<Family, number>;
export function byFamily(types: Review["months"][number]["types"]): ByFamily {
  const out: ByFamily = { water: 0, fire: 0, cold: 0, accident: 0, other: 0 };
  for (const t of types) out[familyOf(t.type)] += t.operations;
  return out;
}

/** Le premier jour d'un mois « 2026-11 », à l'heure du poste. */
export function monthDate(month: string): Date {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1);
}

/** Ce que l'an dernier a apporté dans ce mois-ci et dans le suivant : les deux premières colonnes. */
export function lastYearAhead(months: Review["months"]): { months: string[]; operations: number; family: Family | null } {
  const ahead = months.slice(0, 2);
  const sum = byFamily(ahead.flatMap((m) => m.types));
  const top = [...FAMILIES].sort((a, b) => sum[b] - sum[a])[0];
  return { months: ahead.map((m) => m.month), operations: FAMILIES.reduce((s, f) => s + sum[f], 0), family: sum[top] > 0 ? top : null };
}

export const SLOTS = [0, 1, 2, 3] as const;

/** Part des alertes tombées la nuit (18 h à 6 h) ou le week-end, en points ; `null` sans alerte. */
export function offHours(hours: Review["hours"]): number | null {
  const all = hours.reduce((s, h) => s + h.operations, 0);
  if (all === 0) return null;
  const off = hours.filter((h) => h.day >= 5 || h.slot === 0 || h.slot === 3).reduce((s, h) => s + h.operations, 0);
  return Math.round((100 * off) / all);
}

/** Passé un jour, ceux qui tiennent l'opération se relaient. */
export const RELIEF_MINUTES = 24 * 60;

// --- Ce qu'on en a retenu

export interface Lesson {
  key: string;
  kind: "operation" | "exercise";
  id: string;
  title: string;
  /** Quand elle a été écrite (ms). */
  at: number;
  byName: string;
  text: string;
}

/** Les mots de ceux qui ont clos une opération ou fermé un exercice, le plus récent d'abord. */
export function lessonsOf(reviews: readonly OperationReview[], exercises: readonly { id: string; name: string; lesson: string; closedAt: string | null; closedByName: string | null }[]): Lesson[] {
  return [
    ...reviews.flatMap((o): Lesson[] =>
      o.lesson ? [{ key: o.id, kind: "operation", id: o.id, title: o.title, at: Date.parse(o.declaredAt) + (o.lasted ?? 0) * 60_000, byName: o.lesson.byName, text: o.lesson.text }] : [],
    ),
    ...exercises.flatMap((x): Lesson[] =>
      x.closedAt && x.lesson.trim() ? [{ key: x.id, kind: "exercise", id: x.id, title: x.name, at: Date.parse(x.closedAt), byName: x.closedByName ?? "", text: x.lesson }] : [],
    ),
  ].sort((a, b) => b.at - a.at);
}

export const victimsOf = (o: OperationReview): number => (o.casualties ? o.casualties.dead + o.casualties.injured + o.casualties.missing : 0);
