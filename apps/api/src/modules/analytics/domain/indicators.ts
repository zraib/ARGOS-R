// ============================================================================
// IRIS — les indicateurs du moment, que le Copilot lit pour répondre
//
// Fonctions pures, calculées sur des FAITS déjà enregistrés : le domaine
// (incidents, unités, hôpitaux, équipements), les ordres et les fiches de triage.
// Aucun chiffre inventé : ce qui n'a pas de source vaut `null`, et chaque délai
// dit sur combien de mesures il repose (voir `delays.ts`).
// ============================================================================

import { RESPONSE_STEPS, mean, measure, time, type OrderFact, type ResponseStep, type TriageFact } from "@/modules/analytics/domain/delays";

/** Fenêtre des délais : les étapes franchies dans les 30 derniers jours. */
export const WINDOW_DAYS = 30;

const JOUR = 86_400_000;

// --- Faits lus dans les registres (formes minimales, sans dépendance au domaine)

export interface IncidentFact {
  /** Déclaration (ISO 8601) ; absente pour les incidents d'avant sa notation. */
  createdAt?: string;
  st: string;
  /** Une opération archivée est de l'histoire : elle ne compte plus dans le moment. */
  archived?: boolean;
}

export interface UnitFact {
  dispo: string;
}

export interface HospitalFact {
  id: string;
  nom: string;
  ville: string;
  lits: number;
  occ: number;
  /** Dernière déclaration d'occupation ; absente = n'a rien déclaré. */
  reportedAt?: string;
}

export interface EquipmentFact {
  stock: number;
  threshold: number;
  cond: string;
}

export interface DomainFacts {
  incidents: IncidentFact[];
  units: UnitFact[];
  hospitals: HospitalFact[];
  equipment: EquipmentFact[];
}

// --- Vue rendue

/** Une valeur nommée. */
export interface IndicatorBar {
  /** Clé stable, quand l'écran la traduit (étapes, moyens, issues du triage). */
  key?: string;
  label: string;
  value: number;
  /** Nombre de mesures derrière une moyenne. */
  samples?: number;
}

/** Issues d'une fiche de triage. */
export const TRIAGE_OUTCOMES = ["hospital", "released", "evacuating", "on_site", "deceased"] as const;
export type TriageOutcome = (typeof TRIAGE_OUTCOMES)[number];

export interface StationIndicators {
  kpis: {
    /** Délai moyen alerte → arrivée sur site d'une unité engagée (min), sur la fenêtre ; `null` sans mesure. */
    avgResponse: number | null;
    /** Délai moyen départ en évacuation → admission à l'hôpital (min), sur la fenêtre ; `null` sans mesure. */
    evacAdmit: number | null;
    /** Part des incidents clos parmi ceux qui ne sont pas archivés (%) ; `null` sans incident. */
    closedRate: number | null;
    /** Part des unités déployées (%) ; `null` sans unité. */
    unitsDeployed: number | null;
  };
  /** Ce qu'il y a derrière les indicateurs : nombre de mesures des deux délais, nombre d'unités enregistrées. */
  samples: { avgResponse: number; evacAdmit: number; units: number };
  /** Fenêtre des délais, en jours. */
  windowDays: number;
  /** Délai moyen de chaque étape mesurée sur la fenêtre (min) ; `null` sans aucune mesure. */
  responseTimes: IndicatorBar[] | null;
  /** Incidents déclarés par jour sur 7 jours (dates réelles seulement). */
  incidentTrend: IndicatorBar[];
  /** Taux par famille de moyens, seulement celles qu'on mesure (unités, équipements, hôpitaux). */
  resourceUtil: IndicatorBar[];
  /** Les 6 établissements les plus saturés parmi ceux qui ont déclaré leurs chiffres. */
  hospitalSat: IndicatorBar[];
  /** Où en sont les victimes triées (toutes les fiches) ; `null` sans fiche. */
  triageOutcomes: IndicatorBar[] | null;
}

const STEP_LABEL: Record<ResponseStep, string> = {
  alert_accept: "Alerte → acceptation",
  accept_depart: "Acceptation → départ",
  depart_onsite: "Départ → sur site",
  triage_evac: "Tri → évacuation",
  evac_admit: "Évacuation → admission",
};
const OUTCOME_LABEL: Record<TriageOutcome, string> = {
  hospital: "Admises à l'hôpital",
  released: "Laissées libres",
  evacuating: "En évacuation",
  on_site: "Sur site",
  deceased: "Décédées",
};

/** Où en est une fiche de triage. La catégorie noire prime sur l'étape. */
export function outcomeOf(v: TriageFact): TriageOutcome {
  if (v.color === "black") return "deceased";
  if (v.stage === "hospital" || v.stage === "released" || v.stage === "evacuating") return v.stage;
  return "on_site";
}

/** Minuit local du jour de `t`. */
const midnight = (t: Date): number => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();

/** Les indicateurs de la station. `now` fixe l'heure de calcul (tests). */
export function computeIndicators(domain: DomainFacts, orders: readonly OrderFact[], triage: readonly TriageFact[], now: Date = new Date()): StationIndicators {
  const pct = (num: number, den: number) => (den === 0 ? 0 : Math.round((num / den) * 100));
  const m = measure(orders, triage, { from: now.getTime() - WINDOW_DAYS * JOUR, to: now.getTime() });
  const steps = RESPONSE_STEPS.filter((k) => m[k].length > 0).map((k) => ({ key: k, label: STEP_LABEL[k], value: mean(m[k])!, samples: m[k].length }));

  const current = domain.incidents.filter((i) => !i.archived);
  const closedRate = current.length === 0 ? null : pct(current.filter((i) => i.st === "closed").length, current.length);

  // Incidents déclarés sur 7 jours, dates réelles ; un incident archivé a bien eu lieu ce jour-là.
  const perDay = Array.from({ length: 7 }, () => 0);
  for (const i of domain.incidents) {
    const t = time(i.createdAt);
    if (t === null) continue;
    const back = Math.round((midnight(now) - midnight(new Date(t))) / JOUR);
    if (back >= 0 && back < 7) perDay[6 - back]++;
  }

  // Établissements qui ont déclaré, les 6 plus chargés. Le libellé garde `[id]`
  // (« Hôpital Mohammed V » existe dans plusieurs villes) et ` · Ville`.
  const reporting = domain.hospitals.filter((h) => h.reportedAt && h.lits > 0);
  const hospitalSat = reporting
    .map((h) => ({ label: `[${h.id}] ${h.nom} · ${h.ville}`, value: pct(h.occ, h.lits) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  // Seulement ce qui se mesure : le personnel et les véhicules n'ont pas de taux.
  const unitsDeployed = domain.units.length > 0 ? pct(domain.units.filter((u) => u.dispo === "deployed").length, domain.units.length) : null;
  const sum = (key: "occ" | "lits") => reporting.reduce((s, h) => s + h[key], 0);
  const resourceUtil: IndicatorBar[] = [
    ...(unitsDeployed === null ? [] : [{ key: "units", label: "Unités", value: unitsDeployed }]),
    ...(domain.equipment.length === 0 ? [] : [{ key: "equipment", label: "Équipements", value: pct(domain.equipment.filter((e) => e.stock >= e.threshold && e.cond === "ok").length, domain.equipment.length) }]),
    ...(reporting.length === 0 ? [] : [{ key: "beds", label: "Hôpitaux", value: pct(sum("occ"), sum("lits")) }]),
  ];

  const outcomes = triage.map(outcomeOf);
  const triageOutcomes = TRIAGE_OUTCOMES.map((key) => ({ key, label: OUTCOME_LABEL[key], value: outcomes.filter((o) => o === key).length })).filter((b) => b.value > 0);

  return {
    kpis: { avgResponse: mean(m.alert_onsite), evacAdmit: mean(m.evac_admit), closedRate, unitsDeployed },
    samples: { avgResponse: m.alert_onsite.length, evacAdmit: m.evac_admit.length, units: domain.units.length },
    windowDays: WINDOW_DAYS,
    responseTimes: steps.length > 0 ? steps : null,
    incidentTrend: perDay.map((value, i) => ({ label: i === 6 ? "Auj." : `J-${6 - i}`, value })),
    resourceUtil,
    hospitalSat,
    triageOutcomes: triage.length === 0 ? null : triageOutcomes,
  };
}
