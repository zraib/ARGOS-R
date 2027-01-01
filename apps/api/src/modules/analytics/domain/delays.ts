// ============================================================================
// IRIS — les délais : combien de temps pour agir, étape par étape
//
// Fonctions pures. Un délai se mesure entre deux horodatages déjà enregistrés :
//   - les ordres donnés aux unités : émission (l'alerte), acceptation, jalons
//     « en route » et « sur site » ;
//   - les fiches de triage : premier tri, départ en évacuation, admission.
//
// Aucun chiffre inventé : un délai sans mesure n'existe pas, et chaque délai
// dit sur combien de mesures il repose.
// ============================================================================

const MINUTE = 60_000;

/** Un ordre donné à une unité, réduit à ses horodatages. */
export interface OrderFact {
  /** L'opération servie ; absente d'un ordre hors opération. */
  incidentId?: string;
  /** Émission de l'ordre : l'unité est alertée. */
  issuedAt: string;
  /** Acceptation par l'unité ; absente avant qu'on la note (ou pas encore acceptée). */
  acceptedAt?: string;
  milestones: { key: string; at: string }[];
}

/** Une fiche de triage, réduite à son parcours. */
export interface TriageFact {
  color: string;
  stage: string;
  triagedAt: string;
  history: { kind: string; at: string; stage?: string }[];
}

/** Étapes mesurées, dans l'ordre du parcours : l'unité d'abord, le blessé ensuite. */
export const RESPONSE_STEPS = ["alert_accept", "accept_depart", "depart_onsite", "triage_evac", "evac_admit"] as const;
export type ResponseStep = (typeof RESPONSE_STEPS)[number];
/** Les mesures de chaque étape, et de bout en bout pour l'unité (en minutes). */
export type Measures = Record<ResponseStep | "alert_onsite", number[]>;

/** La période où tombe la FIN d'une étape pour qu'elle compte. */
export interface Period {
  from: number;
  to: number;
}

export const time = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

/** Minutes entre deux instants, si la mesure a un sens : les deux dates se lisent, dans l'ordre, et la fin tombe dans la période. */
export function minutesBetween(start: string | undefined, end: string | undefined, { from, to }: Period): number | null {
  const a = time(start);
  const b = time(end);
  if (a === null || b === null || b < a || b > to || b < from) return null;
  return (b - a) / MINUTE;
}

export const milestone = (o: OrderFact, key: string): string | undefined => o.milestones.find((m) => m.key === key)?.at;

/** Les mesures de chaque étape sur la période. */
export function measure(orders: readonly OrderFact[], triage: readonly TriageFact[], period: Period): Measures {
  const out: Measures = { alert_accept: [], accept_depart: [], depart_onsite: [], alert_onsite: [], triage_evac: [], evac_admit: [] };
  const push = (k: keyof Measures, start: string | undefined, end: string | undefined) => {
    const v = minutesBetween(start, end, period);
    if (v !== null) out[k].push(v);
  };

  for (const o of orders) {
    push("alert_accept", o.issuedAt, o.acceptedAt);
    push("accept_depart", o.acceptedAt, milestone(o, "en_route"));
    push("depart_onsite", milestone(o, "en_route"), milestone(o, "on_site"));
    push("alert_onsite", o.issuedAt, milestone(o, "on_site"));
  }

  for (const v of triage) {
    // Dans l'ordre des gestes : le premier départ en évacuation, puis
    // l'admission rapportée au DERNIER départ qui la précède (une évacuation
    // annulée puis reprise ne compte que pour le trajet qui a abouti).
    const moves = v.history.filter((e) => e.kind === "moved" && e.stage && time(e.at) !== null).sort((a, b) => time(a.at)! - time(b.at)!);
    push("triage_evac", v.triagedAt, moves.find((e) => e.stage === "evacuating")?.at);
    const admission = moves.find((e) => e.stage === "hospital");
    if (admission) push("evac_admit", moves.filter((e) => e.stage === "evacuating" && time(e.at)! <= time(admission.at)!).at(-1)?.at, admission.at);
  }
  return out;
}

/** Moyenne arrondie au dixième ; `null` sans mesure. */
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}

/** Un délai, tel qu'on le lit : ce que fait un cas sur deux, et ce que dépasse un cas sur dix. */
export interface Spread {
  /** Nombre de mesures. */
  samples: number;
  /** Un cas sur deux prend moins (min). */
  median: number;
  /** Neuf cas sur dix prennent moins (min) ; en dessous de dix mesures, le plus long. */
  slow: number;
}

/**
 * La médiane plutôt que la moyenne : une unité venue d'Oujda en quatorze heures
 * ne doit pas faire croire que tout le monde met deux heures.
 */
export function spread(values: readonly number[]): Spread | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const middle = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return { samples: v.length, median: Math.round(middle), slow: Math.round(v[Math.ceil(0.9 * v.length) - 1]) };
}
