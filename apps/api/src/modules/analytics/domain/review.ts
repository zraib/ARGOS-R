// ============================================================================
// IRIS — le retour d'expérience : ce que les opérations passées apprennent
//
// Fonctions pures, sur treize mois : le mois en cours et les douze d'avant, pour
// que le même mois de l'an dernier soit toujours en vue (ADR 0085).
//
//   - ce qui revient : combien d'opérations, par région et par nature ;
//   - quand : par mois, puis par jour de la semaine et par tranche de six heures ;
//   - en combien de temps : chaque étape, chaque région, chaque nature ;
//   - opération par opération : le premier moyen sur zone, la durée, le bilan, et
//     ce que celui qui a clos en a écrit.
//
// Les COMPTES portent sur toute la station : ils ne nomment rien. Une opération
// n'est nommée, et son bilan donné, qu'à un compte qui la voit.
// ============================================================================

import { RESPONSE_STEPS, measure, milestone, minutesBetween, spread, time, type OrderFact, type ResponseStep, type Spread, type TriageFact } from "@/modules/analytics/domain/delays";

/** Les mois d'avant le mois en cours. */
export const MONTHS_BACK = 12;
/** Une journée en quatre tranches : 0 h, 6 h, 12 h, 18 h. */
export const DAY_SLOTS = 4;
/** Opérations rendues au plus, les plus récentes d'abord. */
const OPERATIONS_MAX = 60;

/** Une opération telle que le registre la garde, close et archivée comprises. */
export interface OperationFact {
  id: string;
  title: string;
  type: string;
  region: string;
  /** Déclaration (ISO 8601) ; une opération d'avant sa notation n'entre dans aucun compte. */
  createdAt?: string;
  closedAt?: string;
  closed: boolean;
  casualties?: { dead: number; injured: number; missing: number };
  /** Le mot de celui qui a clos. */
  lesson?: { text: string; byName: string };
}

/** Ce qui s'est produit dans une région, d'une même nature. */
export interface RecurringFact {
  region: string;
  /** Identifiant du type d'incident. */
  type: string;
  operations: number;
  /** La dernière déclaration (ISO 8601). */
  last: string;
}

/** Un mois du calendrier, et les opérations déclarées par nature. */
export interface MonthFact {
  /** « 2026-11 ». */
  month: string;
  types: { type: string; operations: number }[];
}

/** Déclarations d'un jour de la semaine, dans une tranche de six heures. */
export interface HourFact {
  /** 0 = lundi. */
  day: number;
  /** 0 = de minuit à 6 h. */
  slot: number;
  operations: number;
}

/** Une opération passée ou en cours, telle que le lecteur la voit. */
export interface OperationReview {
  id: string;
  title: string;
  type: string;
  region: string;
  declaredAt: string;
  closed: boolean;
  /** Minutes de la déclaration à la première unité sur zone ; `null` : aucune arrivée notée. */
  firstOnSite: number | null;
  /** Minutes de la déclaration à la clôture ; `null` tant qu'elle court. */
  lasted: number | null;
  casualties: { dead: number; injured: number; missing: number } | null;
  lesson: { text: string; byName: string } | null;
}

export interface AnalyticsView {
  /** Premier jour compté (ISO 8601). */
  since: string;
  /** Opérations déclarées sur la période, dans toute la station. */
  operations: number;
  recurring: RecurringFact[];
  /** Treize mois, du plus ancien au mois en cours ; un mois calme y est, vide. */
  months: MonthFact[];
  hours: HourFact[];
  /** Les étapes mesurées, dans l'ordre du parcours. */
  steps: ({ key: ResponseStep } & Spread)[];
  /** De l'ordre donné à l'arrivée sur zone. */
  arrival: Spread | null;
  /** Le même délai, région par région, de la plus lente à la plus rapide. */
  arrivalByRegion: ({ region: string } & Spread)[];
  /** Durée d'une opération close, par nature. */
  lastedByType: ({ type: string } & Spread)[];
  /** Les opérations que le lecteur voit, la plus récente d'abord. */
  reviews: OperationReview[];
}

/** Le premier jour du mois, `back` mois avant celui de `now` (heure locale). */
const monthStart = (now: Date, back: number): Date => new Date(now.getFullYear(), now.getMonth() - back, 1);
const monthKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Compte par clé, dans l'ordre où les clés paraissent. */
function groups<T>(list: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) out.set(key(x), [...(out.get(key(x)) ?? []), x]);
  return out;
}

/** Le retour d'expérience. `sees` : les opérations que le lecteur peut nommer. */
export function buildReview(
  facts: { operations: readonly OperationFact[]; orders: readonly OrderFact[]; triage: readonly TriageFact[] },
  sees: (incidentId: string) => boolean,
  now: Date,
): AnalyticsView {
  const since = monthStart(now, MONTHS_BACK);
  const period = { from: since.getTime(), to: now.getTime() };
  const dated = facts.operations
    .flatMap((o) => {
      const at = time(o.createdAt);
      return at !== null && at >= period.from && at <= period.to ? [{ ...o, at: new Date(at), declaredAt: o.createdAt! }] : [];
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime());

  const recurring = [...groups(dated, (o) => `${o.region}\n${o.type}`).values()]
    .map((list) => ({ region: list[0].region, type: list[0].type, operations: list.length, last: list[0].declaredAt }))
    .sort((a, b) => b.operations - a.operations || b.last.localeCompare(a.last));

  const byMonth = groups(dated, (o) => monthKey(o.at));
  const months = Array.from({ length: MONTHS_BACK + 1 }, (_, i) => {
    const month = monthKey(monthStart(now, MONTHS_BACK - i));
    const types = [...groups(byMonth.get(month) ?? [], (o) => o.type)].map(([type, list]) => ({ type, operations: list.length }));
    return { month, types: types.sort((a, b) => b.operations - a.operations || a.type.localeCompare(b.type)) };
  });

  const hours = [...groups(dated, (o) => `${(o.at.getDay() + 6) % 7} ${Math.floor(o.at.getHours() / (24 / DAY_SLOTS))}`)]
    .map(([key, list]) => {
      const [day, slot] = key.split(" ").map(Number);
      return { day, slot, operations: list.length };
    })
    .sort((a, b) => a.day - b.day || a.slot - b.slot);

  const m = measure(facts.orders, facts.triage, period);
  const steps = RESPONSE_STEPS.flatMap((key) => {
    const s = spread(m[key]);
    return s ? [{ key, ...s }] : [];
  });

  const regionOf = new Map(facts.operations.map((o) => [o.id, o.region]));
  const arrivalByRegion = [...groups(facts.orders.filter((o) => o.incidentId && regionOf.has(o.incidentId)), (o) => regionOf.get(o.incidentId!)!)]
    .flatMap(([region, orders]) => {
      const s = spread(measure(orders, [], period).alert_onsite);
      return s ? [{ region, ...s }] : [];
    })
    .sort((a, b) => b.median - a.median || a.region.localeCompare(b.region, "fr"));

  const lasted = (o: OperationFact): number | null => (o.closed ? minutesBetween(o.createdAt, o.closedAt, period) : null);
  const lastedByType = [...groups(dated, (o) => o.type)]
    .flatMap(([type, list]) => {
      const s = spread(list.flatMap((o) => lasted(o) ?? []));
      return s ? [{ type, ...s }] : [];
    })
    .sort((a, b) => b.median - a.median || a.type.localeCompare(b.type));

  const arrivals = groups(facts.orders.filter((o) => o.incidentId), (o) => o.incidentId!);
  const reviews = dated
    .filter((o) => sees(o.id))
    .slice(0, OPERATIONS_MAX)
    .map((o): OperationReview => {
      const reached = (arrivals.get(o.id) ?? []).flatMap((x) => minutesBetween(o.createdAt, milestone(x, "on_site"), period) ?? []);
      const long = lasted(o);
      return {
        id: o.id,
        title: o.title,
        type: o.type,
        region: o.region,
        declaredAt: o.declaredAt,
        closed: o.closed,
        firstOnSite: reached.length > 0 ? Math.round(Math.min(...reached)) : null,
        lasted: long === null ? null : Math.round(long),
        casualties: o.casualties ? { dead: o.casualties.dead, injured: o.casualties.injured, missing: o.casualties.missing } : null,
        lesson: o.closed && o.lesson ? { text: o.lesson.text, byName: o.lesson.byName } : null,
      };
    });

  return { since: since.toISOString(), operations: dated.length, recurring, months, hours, steps, arrival: spread(m.alert_onsite), arrivalByRegion, lastedByType, reviews };
}
