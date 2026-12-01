// ============================================================================
// ARGOS — statistiques de commandement et analytique, calculées sur un
// INSTANTANÉ du domaine.
//
// Fonctions pures : elles ne lisent que ce qu'on leur donne et n'écrivent
// rien. Sorties du service pour être testées avec des données construites à
// la main, et pour que le service garde la seule responsabilité de l'état.
//
// Aucun chiffre inventé : ce qui n'a pas de source dans le registre vaut
// `null` (les écrans affichent « — »), et un hôpital qui n'a rien déclaré
// (`reportedAt` absent) n'entre dans aucun taux d'occupation.
// ============================================================================

import type { EquipItem } from "@/modules/domain/catalog.data";
import type { HospitalKind } from "@/modules/domain/hospitals.data";
import type { Casualties, Hospital, Incident, Unit } from "@/modules/domain/domain.types";

/** Ce que les calculs ont besoin de voir du domaine. */
export interface DomainSnapshot {
  incidents: Incident[];
  units: Unit[];
  hospitals: Hospital[];
  equipment: EquipItem[];
}

/** Statistiques de commandement (`GET /dashboard/stats`). */
export interface DashStats {
  /**
   * Déclarations (`createdAt`) et clôtures (`closedAt`) par jour, sur les 30
   * derniers jours (jour local, libellé « jj/mm », le plus ancien d'abord).
   * Les incidents sans date n'y figurent pas : voir `undated`.
   */
  evolution: { d: string; opened: number; closed: number }[];
  /** Incidents sans date de déclaration (créés avant qu'on la note) : hors de `evolution`. */
  undated: number;
  severity: { high: number; medium: number; low: number };
  status: { open: number; prog: number; closed: number };
  /** Bilan humain : somme des bilans des incidents non archivés. */
  casualties: Casualties;
  /**
   * Saturation par établissement. `occPct` / `icuPct` valent `null` tant que
   * l'établissement n'a rien déclaré (`Hospital.reportedAt` absent).
   */
  hospitals: { id: string; nom: string; ville: string; kind: HospitalKind; occPct: number | null; icuPct: number | null }[];
  units: { total: number; deployed: number; ready: number; avgReadiness: number };
}

const JOUR = 86_400_000;

/** Minuit local du jour de `t`. */
function minuit(t: Date): number {
  return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
}

/**
 * Combien de jours locaux séparent `iso` d'`aujourdhui` (0 = le même jour) ;
 * `null` pour une date absente ou illisible. Arrondi : un changement d'heure
 * fait durer un jour 23 ou 25 heures.
 */
function joursAvant(iso: string | undefined, aujourdhui: number): number | null {
  if (!iso) return null;
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return Math.round((aujourdhui - minuit(t)) / JOUR);
}

/** Libellé « jj/mm » d'un jour local. */
function jjmm(t: Date): string {
  return `${String(t.getDate()).padStart(2, "0")}/${String(t.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Déclarations et clôtures des `n` derniers jours (le plus ancien d'abord),
 * comptées sur les seules dates réelles des incidents.
 */
function parJour(incidents: Incident[], n: number, now: Date): { day: Date; opened: number; closed: number }[] {
  const aujourdhui = minuit(now);
  const jours = Array.from({ length: n }, (_, i) => ({
    day: new Date(aujourdhui - (n - 1 - i) * JOUR + JOUR / 2),
    opened: 0,
    closed: 0,
  }));
  const place = (iso: string | undefined) => {
    const k = joursAvant(iso, aujourdhui);
    return k === null || k < 0 || k >= n ? undefined : jours[n - 1 - k];
  };
  for (const i of incidents) {
    const o = place(i.createdAt);
    if (o) o.opened++;
    const c = i.st === "closed" ? place(i.closedAt) : undefined;
    if (c) c.closed++;
  }
  return jours;
}

/** Taux d'occupation d'un établissement qui a déclaré ses chiffres ; `null` sinon. */
function occupation(h: Hospital): { occPct: number | null; icuPct: number | null } {
  if (!h.reportedAt) return { occPct: null, icuPct: null };
  return {
    occPct: h.lits > 0 ? Math.round((h.occ / h.lits) * 100) : 0,
    icuPct: h.rea > 0 ? Math.round((h.reaOcc / h.rea) * 100) : 0,
  };
}

/**
 * Vue globale pour le commandement : évolution des déclarations sur 30 jours,
 * répartition par gravité, bilan humain, saturation hospitalière et posture
 * des unités. Tout est compté sur le registre.
 */
export function computeStats(snap: DomainSnapshot, now: Date = new Date()): DashStats {
  const evolution = parJour(snap.incidents, 30, now).map((j) => ({ d: jjmm(j.day), opened: j.opened, closed: j.closed }));
  const undated = snap.incidents.filter((i) => !i.createdAt || Number.isNaN(Date.parse(i.createdAt))).length;

  const severity = {
    high: snap.incidents.filter((i) => i.sev === "high").length,
    medium: snap.incidents.filter((i) => i.sev === "medium").length,
    low: snap.incidents.filter((i) => i.sev === "low").length,
  };

  const status = {
    open: snap.incidents.filter((i) => i.st === "open").length,
    prog: snap.incidents.filter((i) => i.st === "prog").length,
    closed: snap.incidents.filter((i) => i.st === "closed").length,
  };

  // Saturation hospitalière : réseau militaire en tête (chaîne de
  // commandement), puis les établissements qui ont déclaré, du plus tendu au
  // moins tendu, et ceux qui n'ont rien déclaré en dernier.
  const rang = (x: { kind: HospitalKind; occPct: number | null }) => (x.kind === "mil" ? 0 : x.occPct === null ? 2 : 1);
  const hospitals = snap.hospitals
    .map((h) => ({ id: h.id, nom: h.nom, ville: h.ville, kind: h.kind ?? ("civ" as HospitalKind), ...occupation(h) }))
    .sort((a, b) => rang(a) - rang(b) || (b.occPct ?? -1) - (a.occPct ?? -1));

  const units = {
    total: snap.units.length,
    deployed: snap.units.filter((u) => u.dispo === "deployed").length,
    ready: snap.units.filter((u) => u.dispo === "ready").length,
    avgReadiness: Math.round(snap.units.reduce((s, u) => s + u.readiness, 0) / Math.max(1, snap.units.length)),
  };

  // Le bilan venait d'une CONSTANTE du tableau ORSEC de démonstration (42 décès,
  // 318 blessés…) : un poste réel affichait ces chiffres sans aucun incident.
  // Il est désormais la somme des bilans déclarés sur les incidents en cours.
  const enCours = snap.incidents.filter((i) => !i.archived);
  const somme = (k: keyof Casualties) => enCours.reduce((s, i) => s + (i.casualties?.[k] ?? 0), 0);
  const casualties: Casualties = {
    dead: somme("dead"),
    injured: somme("injured"),
    missing: somme("missing"),
    infected: somme("infected"),
    contaminated: somme("contaminated"),
  };

  return { evolution, undated, severity, status, casualties, hospitals, units };
}

/** Une barre d'histogramme de l'analytique : libellé, valeur, couleur. */
export interface AnalyticsBar {
  label: string;
  value: number;
  couleur: string;
}

/**
 * Analytique du catalogue (`GET /catalog`) : indicateurs clés et séries des
 * graphiques. `null` = pas de source réelle dans ARGOS aujourd'hui ; les
 * écrans affichent « — » ou masquent le graphique.
 */
export interface Analytics {
  kpis: {
    /** Délai moyen alerte → arrivée sur site (min). Non suivi : `null`. */
    avgResponse: number | null;
    /** Délai moyen évacuation → admission (min). Non suivi : `null`. */
    evacAdmit: number | null;
    /** Part des incidents clos (%) ; `null` sans incident. */
    closedRate: number | null;
    /** Utilisation globale des moyens (%). Personnel et véhicules non suivis : `null`. */
    util: number | null;
  };
  /** Temps de réponse par étape. Les horodatages d'étape ne sont pas tenus : `null`. */
  responseTimes: AnalyticsBar[] | null;
  /** Incidents déclarés par jour sur 7 jours (dates réelles seulement). */
  incidentTrend: AnalyticsBar[];
  /** Taux par famille de moyens — seulement celles qu'on mesure (unités, équipements, hôpitaux). */
  resourceUtil: AnalyticsBar[];
  /** Les 6 établissements les plus saturés parmi ceux qui ont déclaré leurs chiffres. */
  hospitalSat: AnalyticsBar[];
  /** Issues du triage. Les triages ne sont pas encore tenus par le domaine : `null`. */
  triageOutcomes: AnalyticsBar[] | null;
}

export function computeAnalyticsOf(snap: DomainSnapshot, now: Date = new Date()): Analytics {
  const pct = (num: number, den: number) => (den === 0 ? 0 : Math.round((num / den) * 100));

  // ---- KPIs ------------------------------------------------------------
  // Délais de réponse, d'évacuation et utilisation globale : ARGOS ne tient
  // ni les horodatages d'étape d'une intervention, ni l'engagement du
  // personnel et des véhicules. Ils étaient ESTIMÉS à partir de la gravité et
  // de coefficients supposés ; ils valent désormais `null`.
  const total = snap.incidents.length;
  const closedRate = total === 0 ? null : pct(snap.incidents.filter((i) => i.st === "closed").length, total);

  // ---- incidentTrend : 7 derniers jours, dates de déclaration réelles -----
  const incidentTrend = parJour(snap.incidents, 7, now).map((j, i) => ({
    label: i === 6 ? "Auj." : `J-${6 - i}`,
    value: j.opened,
    couleur: j.opened >= 5 ? "#EF4444" : "#C9A84C",
  }));

  // ---- hospitalSat : établissements qui ont déclaré, top 6 -------------
  // Le libellé garde `[id]` (plusieurs établissements portent le même nom,
  // « Hôpital Mohammed V » existe dans plusieurs villes) et ` · Ville`.
  const declares = snap.hospitals.filter((h) => h.reportedAt && h.lits > 0);
  const hospitalSat = declares
    .map((h) => ({ id: h.id, nom: h.nom, ville: h.ville, sat: pct(h.occ, h.lits) }))
    .sort((a, b) => b.sat - a.sat)
    .slice(0, 6)
    .map((h) => ({
      label: `[${h.id}] ${h.nom} · ${h.ville}`,
      value: h.sat,
      couleur: h.sat >= 90 ? "#EF4444" : h.sat >= 75 ? "#F59E0B" : h.sat >= 60 ? "#C9A84C" : h.sat >= 40 ? "#3B82F6" : "#10B981",
    }));

  // ---- resourceUtil : seulement ce qui se mesure ------------------------
  //   Unités      : part des unités déployées (registre des unités) ;
  //   Équipements : part des articles en état et au-dessus de leur seuil ;
  //   Hôpitaux    : lits occupés / lits armés des établissements qui ont déclaré.
  // Personnel et véhicules n'ont pas de suivi d'engagement : absents.
  const resourceUtil: AnalyticsBar[] = [];
  if (snap.units.length > 0) {
    resourceUtil.push({ label: "Unités", value: pct(snap.units.filter((u) => u.dispo === "deployed").length, snap.units.length), couleur: "#C9A84C" });
  }
  if (snap.equipment.length > 0) {
    const ok = snap.equipment.filter((e) => e.stock >= e.threshold && e.cond === "ok").length;
    resourceUtil.push({ label: "Équipements", value: pct(ok, snap.equipment.length), couleur: "#10B981" });
  }
  if (declares.length > 0) {
    const occ = declares.reduce((s, h) => s + h.occ, 0);
    const lits = declares.reduce((s, h) => s + h.lits, 0);
    resourceUtil.push({ label: "Hôpitaux", value: pct(occ, lits), couleur: "#EF4444" });
  }

  return {
    kpis: { avgResponse: null, evacAdmit: null, closedRate, util: null },
    responseTimes: null,
    incidentTrend,
    resourceUtil,
    hospitalSat,
    triageOutcomes: null,
  };
}
