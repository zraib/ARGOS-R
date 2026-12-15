// ============================================================================
// IRIS — Copilot · les données que lit la Couche 1, et leurs petites règles
//
// Les FORMES sont celles du contrat de l'API (les mêmes que le poste lisait).
// Les règles ci-dessous (bilan humain consolidé, tableau ORSEC, occupation
// déclarée) sont la copie de celles du poste web, qui les garde pour ses
// écrans : la Couche 1 tourne désormais ici, sur les données que le compte a
// le droit de lire (ADR 0030).
// ============================================================================

import type { AlertLevel, Hospital, Incident, Shelter, Unit } from "@/modules/domain/domain.types";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { SeismicEvent } from "@/modules/domain/seismic.service";
import type { RiskPrediction } from "@/modules/domain/risk.types";
import type { AnalyticsView } from "@/modules/analytics/application/analytics.service";
import type { AnalyticsBar } from "@/modules/analytics/domain/analytics";
import type { OrsecBoardView } from "@/modules/orsec/application/orsec.service";
import type { TransportMovement } from "@/modules/transport/application/transport.service";
import { zone } from "./clock";

export type { AlertLevel, DashStats, EquipItem, Hospital, Incident, OrsecBoardView, RiskPrediction, SeismicEvent, Shelter, TransportMovement, Unit };
export type Analytics = AnalyticsView;
export type Bar = AnalyticsBar;
export type IncidentType = string;

/** Jour et heure courts, en français, à l'heure du poste (« 15 déc., 06:42 »). */
export function formatDayTime(v: string | number | Date | null | undefined, _lang: "fr" = "fr"): string {
  if (v === null || v === undefined || v === "") return "—";
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", { timeZone: zone(), day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

// --- Incidents actifs ----------------------------------------------------------

export function isActiveIncident(i: { st?: string; archived?: boolean } | null | undefined): boolean {
  return i != null && i.st !== "closed" && !i.archived;
}

export function filterActiveIncidents<T extends { st?: string; archived?: boolean }>(list: T[]): T[] {
  return list.filter(isActiveIncident);
}


// --- Bilan humain consolidé ----------------------------------------------------

export function isEpidemicType(type: string | null | undefined): boolean {
  if (!type) return false;
  const t = String(type).toLowerCase();
  return (
    t === "epidemic" ||
    t.includes("epidemi") ||
    t.includes("epidem") ||
    t === "pandemic" ||
    t === "outbreak" ||
    t.includes("maladie") ||
    t.includes("chamber") === false && (t.includes("cholera") || t === "foyer")
  );
}

export function isHazmatType(type: string | null | undefined): boolean {
  if (!type) return false;
  const t = String(type).toLowerCase();
  if (["nrbc", "nrbcc", "nrb", "cbrn", "cbrnc", "chemical", "industrial", "chimique", "radiologique", "nucleaire", "biologique_risk", "toxic", "toxique"].includes(t)) return true;
  if (t.includes("nrbc") || t.includes("cbrn")) return true;
  if (t.includes("chim") && !t.includes("chirurg")) return true;
  if (t.includes("industriel") || t.includes("industrial")) return true;
  if (t.includes("radiol") || t.includes("nucle") || t.includes("toxique") || t.includes("toxic")) return true;
  if (t.includes("gaz") && (t.includes("tox") || t.includes("indust") || t.includes("cbrn") || t.includes("nrbc"))) return true;
  return false;
}

export function casualtyKind(incType: string | null | undefined): "trauma" | "epidemic" | "hazmat" {
  if (isEpidemicType(incType)) return "epidemic";
  if (isHazmatType(incType)) return "hazmat";
  return "trauma";
}

/** Une ligne agrégée PAR TYPE d'incident (pour la colonne par type). */
export interface CasualtyPerType {
  type: string;
  dead: number;
  injured: number;
  missing: number;
  infected: number;
  exposed: number;
  contaminated: number;
  rescued: number;
  /** Σ toutes dimensions victimaires */
  total: number;
}

/** Totaux bilan humain + 4 KPIs dynamiques pour la tuile casualties. */
export interface CasualtyAggregate {
  byType: CasualtyPerType[];
  topImpact: Array<{ incident: Incident; impact: number }>;
  totals: {
    dead: number; injured: number; missing: number; rescued: number;
    infected: number; exposed: number; contaminated: number;
  };
  flags: { hasEpidemic: boolean; hasNrb: boolean; hasTrauma: boolean };
}

export function aggregateCasualties(
  incidents: Incident[],
  dashStats: DashStats | null | undefined,
  topLimit = 4,
  perTypeLimit = 6,): CasualtyAggregate {
  const byType = new Map<string, CasualtyPerType>();
  const totals = { dead: 0, injured: 0, missing: 0, infected: 0, exposed: 0, contaminated: 0, rescued: 0 };
  const topImpact: Array<{ incident: Incident; impact: number }> = [];

  for (const inc of incidents) {
    const c = inc.casualties;
    const d = c?.dead ?? 0;
    const miss = c?.missing ?? 0;
    const injuredRaw = c?.injured ?? 0;
    const kind = casualtyKind(inc.type); // trauma | epidemic | hazmat

    // — Alias rétro-compat : injured → infect / contam / exposé
    // Pour ÉPIDÉMIE : infecté (injured si champ infecté absent)
    const infected =
      c?.infected ??
      (kind === "epidemic" && injuredRaw > 0
        ? injuredRaw
        : 0);
    // Pour HAZMAT (NRBC / industriel / chimique) : contaminé (injured si absent)
    // → exposed aussi (fallback exposé si contaminé absent mais injured là)
    const contaminated =
      c?.contaminated ??
      (kind === "hazmat" && injuredRaw > 0
        ? injuredRaw
        : 0);
    // Les « exposés » ne sont pas saisis par incident : ils se lisent depuis
    // les blessés d'un incident NRBC quand aucun contaminé n'est déclaré.
    const exposed = kind === "hazmat" && contaminated === 0 && injuredRaw > 0 ? injuredRaw : 0;
    // Semantic injured (la dim VICTIME PRINCIPALE pour l'UI)
    const semanticInjured =
      kind === "epidemic"
        ? infected
        : kind === "hazmat"
          ? contaminated > 0
            ? contaminated
            : exposed
          : injuredRaw;

    const impact = d + semanticInjured + miss + infected + exposed + contaminated;

    totals.dead += d;
    totals.injured += injuredRaw; // blessés "brut" stats trauma
    totals.missing += miss;
    totals.infected += infected;
    totals.exposed += exposed;
    totals.contaminated += contaminated;

    if (impact > 0) topImpact.push({ incident: inc, impact });

    const cur = byType.get(inc.type) ?? {
      type: inc.type,
      dead: 0, injured: 0, missing: 0, infected: 0, exposed: 0, contaminated: 0, rescued: 0, total: 0,
    };
    cur.dead += d; cur.injured += injuredRaw; cur.missing += miss;
    cur.infected += infected; cur.exposed += exposed; cur.contaminated += contaminated;
    cur.total += impact;
    byType.set(inc.type, cur);
  }

  const sortedTypes = [...byType.values()].sort((a, b) => b.total - a.total).slice(0, perTypeLimit);
  const sortedTop = [...topImpact].sort((a, b) => b.impact - a.impact).slice(0, topLimit);

  // Fusion avec le bilan de l'API (DashStats.casualties) : il est la SOMME des
  // bilans des incidents non archivés, donc les mêmes incidents que la liste
  // locale. Le plus grand des deux l'emporte, sans jamais additionner : une
  // addition compterait deux fois chaque infecté ou contaminé.
  const fromDash = dashStats?.casualties;
  const aggTotals = {
    dead: Math.max(totals.dead, fromDash?.dead ?? 0),
    injured: Math.max(totals.injured, fromDash?.injured ?? 0),
    missing: Math.max(totals.missing, fromDash?.missing ?? 0),
    rescued: totals.rescued,
    infected: Math.max(totals.infected, fromDash?.infected ?? 0),
    exposed: totals.exposed,
    contaminated: Math.max(totals.contaminated, fromDash?.contaminated ?? 0),
  };

  const hasEpi =
    aggTotals.infected > 0 || incidents.some((i) => casualtyKind(i.type) === "epidemic");
  const hasNrb =
    aggTotals.contaminated > 0 ||
    aggTotals.exposed > 0 ||
    incidents.some((i) => casualtyKind(i.type) === "hazmat");
  const hasTrauma = aggTotals.injured > 0 && !hasEpi && !hasNrb;
  const flags = { hasEpidemic: hasEpi, hasNrb: hasNrb, hasTrauma };

  return {
    byType: sortedTypes,
    topImpact: sortedTop,
    totals: aggTotals,
    flags,
  };
}


// --- Occupation déclarée des hôpitaux -------------------------------------------

type Occupation = Pick<Hospital, "reportedAt" | "lits" | "occ" | "reserved" | "rea" | "reaOcc">;

/** L'établissement a-t-il déclaré son occupation ? */
export function isReported(h: Pick<Hospital, "reportedAt">): boolean {
  return Boolean(h.reportedAt);
}

/** Lits libres déclarés (armés − occupés − réservés, comme dans Hospinet) ; `null` sans déclaration. */
export function freeBeds(h: Occupation): number | null {
  return isReported(h) ? Math.max(0, h.lits - h.occ - (h.reserved ?? 0)) : null;
}

/** Lits de réanimation libres déclarés ; `null` sans déclaration. */
export function freeIcuBeds(h: Occupation): number | null {
  return isReported(h) ? Math.max(0, h.rea - h.reaOcc) : null;
}

/** Taux d'occupation déclaré (0–100) ; `null` sans déclaration. */
export function occupancyPct(h: Occupation): number | null {
  if (!isReported(h)) return null;
  return h.lits > 0 ? Math.round((h.occ / h.lits) * 100) : 0;
}

/** Taux d'occupation déclaré de la réanimation (0–100) ; `null` sans déclaration. */
export function icuOccupancyPct(h: Occupation): number | null {
  if (!isReported(h)) return null;
  return h.rea > 0 ? Math.round((h.reaOcc / h.rea) * 100) : 0;
}

// --- Tableau ORSEC bâti sur les sources du compte --------------------------------

/** Tableau ORSEC du poste — chaque valeur sans source réelle vaut `null`. */
export interface LiveOrsecBoard {
  /** Niveau d'alerte national (API `/alert-level`). */
  planLevel: 1 | 2 | 3 | 4;
  casualties: { dead: number; injured: number; missing: number; rescued: number | null };
  units: { engaged: number; available: number };
  /** Effectifs déclarés des unités déployées / prêtes. */
  personnel: { engaged: number; available: number };
  vehicles: { engaged: number | null; available: number | null };
  /** Lits occupés / lits armés des établissements déclarés, en %, ou `null` sans déclaration. */
  hospitalLoad: number | null;
  sheltersActive: number;
  /** État du plan ORSEC, ou `null` quand le compte ne lit pas `/orsec` (ou pas encore). */
  plan: { active: boolean; since: string | null; byName: string | null } | null;
  org: { role: string; name: string }[];
  /** Décisions consignées, de la plus ancienne à la plus récente. */
  decisions: { time: string; author: string; decision: string }[];
  duty: { role: string; name: string }[];
}

/** Ce que le poste sait, tel que le magasin le tient. */
export interface OrsecSources {
  alertLevel: 1 | 2 | 3 | 4;
  dashStats: DashStats | null;
  incidents: Pick<Incident, "archived" | "casualties">[];
  units: Pick<Unit, "dispo" | "eff">[];
  hospitals: Pick<Hospital, "lits" | "occ" | "reportedAt">[];
  shelters: unknown[];
  /** Le tableau servi par `/orsec`, s'il a été lu. */
  board?: OrsecBoardView | null;
}

/** Assemble le tableau ORSEC à partir des sources réelles. */
export function buildOrsecBoard(src: OrsecSources): LiveOrsecBoard {
  const fromStats = src.dashStats?.casualties;
  const fromIncidents = src.incidents
    .filter((i) => !i.archived)
    .reduce(
      (a, i) => ({
        dead: a.dead + (i.casualties?.dead ?? 0),
        injured: a.injured + (i.casualties?.injured ?? 0),
        missing: a.missing + (i.casualties?.missing ?? 0),
      }),
      { dead: 0, injured: 0, missing: 0 },
    );
  const cas = fromStats ?? fromIncidents;

  const deployed = src.units.filter((u) => u.dispo === "deployed");
  const ready = src.units.filter((u) => u.dispo === "ready");
  const eff = (list: Pick<Unit, "eff">[]) => list.reduce((n, u) => n + Math.max(0, u.eff ?? 0), 0);

  // Seuls les établissements qui ont déclaré leur occupation comptent : un
  // hôpital « non renseigné » n'est pas un hôpital vide.
  const declared = src.hospitals.filter((h) => h.reportedAt);
  const lits = declared.reduce((n, h) => n + Math.max(0, h.lits), 0);
  const occ = declared.reduce((n, h) => n + Math.max(0, h.occ), 0);

  const o = src.board ?? null;
  // La main courante arrive la plus récente d'abord ; le résumé la lit dans
  // l'ordre du temps, comme on la lirait sur papier.
  const decisions = (o?.journal ?? [])
    .filter((e) => e.kind === "decision")
    .reverse()
    .map((e) => ({ time: formatDayTime(e.at, "fr"), author: e.authorName || e.author, decision: e.text }));
  return {
    planLevel: src.alertLevel,
    casualties: { dead: cas.dead, injured: cas.injured, missing: cas.missing, rescued: null },
    units: { engaged: deployed.length, available: ready.length },
    personnel: { engaged: eff(deployed), available: eff(ready) },
    vehicles: { engaged: null, available: null },
    hospitalLoad: lits > 0 ? Math.round((100 * occ) / lits) : null,
    sheltersActive: src.shelters.length,
    plan: o
      ? { active: o.activation.active, since: o.activation.since ?? null, byName: o.activation.byName ?? o.activation.by ?? null }
      : null,
    org: (o?.organisation ?? []).map(({ role, name }) => ({ role, name })),
    decisions,
    duty: (o?.duty ?? []).map(({ role, name }) => ({ role, name })),
  };
}

/** Une valeur du tableau pour un texte : « — » quand elle n'a pas de source. */
export function orsecValue(v: number | null, suffix = ""): string {
  return v === null ? "—" : `${v}${suffix}`;
}
