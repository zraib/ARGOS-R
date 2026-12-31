// ============================================================================
// IRIS — analytique de la station : indicateurs, délais d'intervention et
// séries des graphiques, calculés sur des FAITS déjà enregistrés.
//
// Fonctions pures : elles ne lisent que ce qu'on leur donne et n'écrivent
// rien. Les faits viennent de trois registres tenus par le serveur :
//   - le domaine (incidents, unités, hôpitaux, équipements) ;
//   - les missions d'engagement d'une unité (`order`) : émission (l'alerte),
//     acceptation, jalons « en route » et « sur site » ;
//   - les fiches de triage : premier tri, départ en évacuation, admission.
//
// Aucun chiffre inventé : un délai sans mesure vaut `null` (les écrans
// affichent « — »), et chaque délai dit sur combien de mesures il repose.
// ============================================================================

/** Fenêtre des délais : les étapes franchies dans les 30 derniers jours. */
export const WINDOW_DAYS = 30;

const MINUTE = 60_000;
const JOUR = 86_400_000;

// ---------------------------------------------------------------------------
// Faits lus dans les registres (formes minimales, sans dépendance au domaine)
// ---------------------------------------------------------------------------

export interface IncidentFact {
  /** Déclaration (ISO 8601) ; absente pour les incidents d'avant sa notation. */
  createdAt?: string;
  st: string;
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

/** Une mission d'engagement d'unité (`order`), réduite à ses horodatages. */
export interface OrderFact {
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

// ---------------------------------------------------------------------------
// Vue rendue
// ---------------------------------------------------------------------------

/** Une barre de graphique : clé stable (traduite à l'écran), libellé, valeur, couleur. */
export interface AnalyticsBar {
  /** Clé stable de la barre, quand l'écran la traduit (étapes, moyens, issues du triage). */
  key?: string;
  label: string;
  value: number;
  couleur: string;
  /** Nombre de mesures derrière une moyenne. */
  samples?: number;
}

/** Étapes mesurées, dans l'ordre du parcours. */
export const RESPONSE_STEPS = ["alert_accept", "accept_depart", "depart_onsite", "triage_evac", "evac_admit"] as const;
export type ResponseStep = (typeof RESPONSE_STEPS)[number];

/** Issues d'une fiche de triage. */
export const TRIAGE_OUTCOMES = ["hospital", "released", "evacuating", "on_site", "deceased"] as const;
export type TriageOutcome = (typeof TRIAGE_OUTCOMES)[number];

export interface AnalyticsView {
  kpis: {
    /** Délai moyen alerte → arrivée sur site d'une unité engagée (min), sur la fenêtre ; `null` sans mesure. */
    avgResponse: number | null;
    /** Délai moyen départ en évacuation → admission à l'hôpital (min), sur la fenêtre ; `null` sans mesure. */
    evacAdmit: number | null;
    /** Part des incidents clos (%) ; `null` sans incident. */
    closedRate: number | null;
    /** Part des unités déployées (%) ; `null` sans unité. */
    unitsDeployed: number | null;
  };
  /** Ce qu'il y a derrière les indicateurs : nombre de mesures des deux délais, nombre d'unités enregistrées. */
  samples: { avgResponse: number; evacAdmit: number; units: number };
  /** Fenêtre des délais, en jours. */
  windowDays: number;
  /** Délai moyen de chaque étape mesurée sur la fenêtre (min) ; `null` sans aucune mesure. */
  responseTimes: AnalyticsBar[] | null;
  /** Incidents déclarés par jour sur 7 jours (dates réelles seulement). */
  incidentTrend: AnalyticsBar[];
  /** Taux par famille de moyens — seulement celles qu'on mesure (unités, équipements, hôpitaux). */
  resourceUtil: AnalyticsBar[];
  /** Les 6 établissements les plus saturés parmi ceux qui ont déclaré leurs chiffres. */
  hospitalSat: AnalyticsBar[];
  /** Où en sont les victimes triées (toutes les fiches) ; `null` sans fiche. */
  triageOutcomes: AnalyticsBar[] | null;
}

const STEP_LABEL: Record<ResponseStep, string> = {
  alert_accept: "Alerte → acceptation",
  accept_depart: "Acceptation → départ",
  depart_onsite: "Départ → sur site",
  triage_evac: "Tri → évacuation",
  evac_admit: "Évacuation → admission",
};
const STEP_COLOR: Record<ResponseStep, string> = {
  alert_accept: "#C9A84C",
  accept_depart: "#C9A84C",
  depart_onsite: "#C9A84C",
  triage_evac: "#3B82F6",
  evac_admit: "#3B82F6",
};
const OUTCOME_LABEL: Record<TriageOutcome, string> = {
  hospital: "Admises à l'hôpital",
  released: "Laissées libres",
  evacuating: "En évacuation",
  on_site: "Sur site",
  deceased: "Décédées",
};
/** Les teintes des étapes de l'écran Triage ; la catégorie noire en gris sombre. */
const OUTCOME_COLOR: Record<TriageOutcome, string> = {
  hospital: "#10B981",
  released: "#9CA3AF",
  evacuating: "#3B82F6",
  on_site: "#F59E0B",
  deceased: "#374151",
};

// ---------------------------------------------------------------------------
// Délais
// ---------------------------------------------------------------------------

const time = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

/**
 * Une mesure entre deux instants, gardée si elle a un sens : les deux dates
 * se lisent, la fin ne précède pas le début, et la fin tombe dans la fenêtre.
 */
function measure(start: string | undefined, end: string | undefined, now: number): number | null {
  const a = time(start);
  const b = time(end);
  if (a === null || b === null || b < a) return null;
  if (b > now || b < now - WINDOW_DAYS * JOUR) return null;
  return (b - a) / MINUTE;
}

/** Moyenne arrondie au dixième de minute ; `null` sans mesure. */
function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}

/** Les mesures de chaque étape (et de l'alerte → sur site) sur la fenêtre. */
export function responseMeasures(orders: OrderFact[], triage: TriageFact[], now: Date): Record<ResponseStep | "alert_onsite", number[]> {
  const t = now.getTime();
  const out: Record<ResponseStep | "alert_onsite", number[]> = {
    alert_accept: [],
    accept_depart: [],
    depart_onsite: [],
    alert_onsite: [],
    triage_evac: [],
    evac_admit: [],
  };
  const push = (k: keyof typeof out, v: number | null) => {
    if (v !== null) out[k].push(v);
  };

  for (const o of orders) {
    const at = (key: string) => o.milestones.find((m) => m.key === key)?.at;
    push("alert_accept", measure(o.issuedAt, o.acceptedAt, t));
    push("accept_depart", measure(o.acceptedAt, at("en_route"), t));
    push("depart_onsite", measure(at("en_route"), at("on_site"), t));
    push("alert_onsite", measure(o.issuedAt, at("on_site"), t));
  }

  for (const v of triage) {
    // Parcours dans l'ordre des gestes : le premier départ en évacuation, puis
    // l'admission rapportée au DERNIER départ qui la précède (une évacuation
    // annulée puis reprise ne compte que pour le trajet qui a abouti).
    const moves = v.history
      .filter((e) => e.kind === "moved" && e.stage && time(e.at) !== null)
      .sort((a, b) => (time(a.at) ?? 0) - (time(b.at) ?? 0));
    const firstEvac = moves.find((e) => e.stage === "evacuating");
    if (firstEvac) push("triage_evac", measure(v.triagedAt, firstEvac.at, t));
    const admission = moves.find((e) => e.stage === "hospital");
    if (admission) {
      const before = moves.filter((e) => e.stage === "evacuating" && (time(e.at) ?? 0) <= (time(admission.at) ?? 0)).at(-1);
      if (before) push("evac_admit", measure(before.at, admission.at, t));
    }
  }
  return out;
}

/** Où en est une fiche de triage. La catégorie noire prime sur l'étape. */
export function outcomeOf(v: TriageFact): TriageOutcome {
  if (v.color === "black") return "deceased";
  if (v.stage === "hospital" || v.stage === "released" || v.stage === "evacuating") return v.stage;
  return "on_site";
}

// ---------------------------------------------------------------------------
// Vue complète
// ---------------------------------------------------------------------------

/** Minuit local du jour de `t`. */
function minuit(t: Date): number {
  return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
}

/**
 * Indicateurs et graphiques de la station. `now` fixe l'heure de calcul
 * (tests) ; les délais ne retiennent que les étapes franchies sur la fenêtre.
 */
export function computeAnalytics(domain: DomainFacts, orders: OrderFact[], triage: TriageFact[], now: Date = new Date()): AnalyticsView {
  const pct = (num: number, den: number) => (den === 0 ? 0 : Math.round((num / den) * 100));

  // ---- délais ------------------------------------------------------------
  const m = responseMeasures(orders, triage, now);
  const steps = RESPONSE_STEPS.filter((k) => m[k].length > 0).map((k) => ({
    key: k,
    label: STEP_LABEL[k],
    value: mean(m[k]) as number,
    couleur: STEP_COLOR[k],
    samples: m[k].length,
  }));

  // ---- taux de clôture -----------------------------------------------------
  const total = domain.incidents.length;
  const closedRate = total === 0 ? null : pct(domain.incidents.filter((i) => i.st === "closed").length, total);

  // ---- tendance : incidents déclarés sur 7 jours, dates réelles -------------
  const aujourdhui = minuit(now);
  const parJour = Array.from({ length: 7 }, () => 0);
  for (const i of domain.incidents) {
    const t = time(i.createdAt);
    if (t === null) continue;
    const k = Math.round((aujourdhui - minuit(new Date(t))) / JOUR);
    if (k >= 0 && k < 7) parJour[6 - k]++;
  }
  const incidentTrend = parJour.map((value, i) => ({
    label: i === 6 ? "Auj." : `J-${6 - i}`,
    value,
    couleur: value >= 5 ? "#EF4444" : "#C9A84C",
  }));

  // ---- saturation : établissements qui ont déclaré, top 6 ------------------
  // Le libellé garde `[id]` (plusieurs établissements portent le même nom,
  // « Hôpital Mohammed V » existe dans plusieurs villes) et ` · Ville`.
  const declares = domain.hospitals.filter((h) => h.reportedAt && h.lits > 0);
  const hospitalSat = declares
    .map((h) => ({ id: h.id, nom: h.nom, ville: h.ville, sat: pct(h.occ, h.lits) }))
    .sort((a, b) => b.sat - a.sat)
    .slice(0, 6)
    .map((h) => ({
      label: `[${h.id}] ${h.nom} · ${h.ville}`,
      value: h.sat,
      couleur: h.sat >= 90 ? "#EF4444" : h.sat >= 75 ? "#F59E0B" : h.sat >= 60 ? "#C9A84C" : h.sat >= 40 ? "#3B82F6" : "#10B981",
    }));

  // ---- utilisation : seulement ce qui se mesure ----------------------------
  //   Unités      : part des unités déployées ;
  //   Équipements : part des articles en état et au-dessus de leur seuil ;
  //   Hôpitaux    : lits occupés / lits armés des établissements qui ont déclaré.
  // Personnel et véhicules n'ont pas de suivi d'engagement : absents.
  const resourceUtil: AnalyticsBar[] = [];
  const unitsDeployed = domain.units.length > 0 ? pct(domain.units.filter((u) => u.dispo === "deployed").length, domain.units.length) : null;
  if (unitsDeployed !== null) resourceUtil.push({ key: "units", label: "Unités", value: unitsDeployed, couleur: "#C9A84C" });
  if (domain.equipment.length > 0) {
    const ok = domain.equipment.filter((e) => e.stock >= e.threshold && e.cond === "ok").length;
    resourceUtil.push({ key: "equipment", label: "Équipements", value: pct(ok, domain.equipment.length), couleur: "#10B981" });
  }
  if (declares.length > 0) {
    const occ = declares.reduce((s, h) => s + h.occ, 0);
    const lits = declares.reduce((s, h) => s + h.lits, 0);
    resourceUtil.push({ key: "beds", label: "Hôpitaux", value: pct(occ, lits), couleur: "#EF4444" });
  }

  // ---- issues du triage : toutes les fiches, où en est chaque victime -------
  const counts = new Map<TriageOutcome, number>();
  for (const v of triage) counts.set(outcomeOf(v), (counts.get(outcomeOf(v)) ?? 0) + 1);
  const triageOutcomes =
    triage.length === 0
      ? null
      : TRIAGE_OUTCOMES.filter((k) => (counts.get(k) ?? 0) > 0).map((k) => ({
          key: k,
          label: OUTCOME_LABEL[k],
          value: counts.get(k) ?? 0,
          couleur: OUTCOME_COLOR[k],
        }));

  return {
    kpis: { avgResponse: mean(m.alert_onsite), evacAdmit: mean(m.evac_admit), closedRate, unitsDeployed },
    samples: { avgResponse: m.alert_onsite.length, evacAdmit: m.evac_admit.length, units: domain.units.length },
    windowDays: WINDOW_DAYS,
    responseTimes: steps.length > 0 ? steps : null,
    incidentTrend,
    resourceUtil,
    hospitalSat,
    triageOutcomes,
  };
}
