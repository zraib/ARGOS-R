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
import { addTolls, casualtyKind, sumTolls, tollOf, type Toll } from "@/shared/casualties";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { SeismicEvent } from "@/modules/domain/seismic.service";
import type { WatchView } from "@/modules/anticipation/application/anticipation.service";
import type { StationIndicators } from "@/modules/analytics/application/analytics.service";
import type { IndicatorBar } from "@/modules/analytics/domain/indicators";
import type { OrsecBoardView } from "@/modules/orsec/application/orsec.service";
import type { TransportMovement } from "@/modules/transport/application/transport.service";
import { declaredMs } from "@/shared/stamp";
import { zone } from "./clock";

export type { AlertLevel, DashStats, EquipItem, Hospital, Incident, OrsecBoardView, SeismicEvent, Shelter, TransportMovement, Unit, WatchView };
export type Analytics = StationIndicators;
export type Bar = IndicatorBar;
export type IncidentType = string;

/** Jour et heure courts, en français, à l'heure du poste (« 15 déc., 06:42 »). */
export function formatDayTime(v: string | number | Date | null | undefined, _lang: "fr" = "fr"): string {
  if (v === null || v === undefined || v === "") return "—";
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", { timeZone: zone(), day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

/**
 * L'incident tel que le Copilot le cite : `time` devient « 13 déc., 07:12 »,
 * pour lui et ses sous-incidents. L'heure seule du registre se lisait comme
 * celle du jour, et le modèle la répétait.
 */
export function withDeclaredLabel(i: Incident): Incident {
  const dated = <T extends { createdAt?: string; time: string }>(x: T): T => {
    const ms = declaredMs(x);
    return ms === null ? x : { ...x, time: formatDayTime(ms), createdAt: new Date(ms).toISOString() };
  };
  return { ...dated(i), ...(i.subIncidents ? { subIncidents: i.subIncidents.map(dated) } : {}) };
}

// --- Incidents actifs ----------------------------------------------------------

export function isActiveIncident(i: { st?: string; archived?: boolean } | null | undefined): boolean {
  return i != null && i.st !== "closed" && !i.archived;
}

export function filterActiveIncidents<T extends { st?: string; archived?: boolean }>(list: T[]): T[] {
  return list.filter(isActiveIncident);
}


// --- Bilan humain consolidé ----------------------------------------------------

/** Une ligne agrégée PAR TYPE d'incident. */
export interface CasualtyPerType extends Toll {
  type: string;
}

/** Bilan consolidé et détail par type, lus par `tollOf` : une personne n'est comptée qu'une fois. */
export interface CasualtyAggregate {
  byType: CasualtyPerType[];
  totals: Toll;
  flags: { hasEpidemic: boolean; hasNrb: boolean; hasTrauma: boolean };
}

/** Agrège les bilans des incidents non archivés, comme `GET /dashboard/stats`. */
export function aggregateCasualties(incidents: Incident[], perTypeLimit = 6): CasualtyAggregate {
  const list = incidents.filter((i) => !i.archived);
  const byType = new Map<string, CasualtyPerType>();
  for (const i of list) {
    const t = tollOf(i.type, i.casualties);
    const cur = byType.get(i.type);
    byType.set(i.type, { type: i.type, ...(cur ? addTolls(cur, t) : t) });
  }
  const totals = sumTolls(list);
  const hasEpidemic = totals.infected > 0 || list.some((i) => casualtyKind(i.type) === "epidemic");
  const hasNrb = totals.contaminated > 0 || list.some((i) => casualtyKind(i.type) === "hazmat");
  return {
    byType: [...byType.values()].sort((a, b) => b.total - a.total).slice(0, perTypeLimit),
    totals,
    flags: { hasEpidemic, hasNrb, hasTrauma: totals.injured > 0 },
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
  casualties: Toll;
  units: { engaged: number; available: number };
  /** Effectifs déclarés des unités déployées / prêtes. */
  personnel: { engaged: number; available: number };
  /** Les convois que le compte suit. */
  convoys: { enRoute: number; planned: number };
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
  incidents: Pick<Incident, "type" | "archived" | "casualties">[];
  units: Pick<Unit, "dispo" | "eff">[];
  hospitals: Pick<Hospital, "lits" | "occ" | "reportedAt">[];
  shelters: unknown[];
  movements: Pick<TransportMovement, "status">[];
  /** Le tableau servi par `/orsec`, s'il a été lu. */
  board?: OrsecBoardView | null;
}

/** Assemble le tableau ORSEC à partir des sources réelles. */
export function buildOrsecBoard(src: OrsecSources): LiveOrsecBoard {
  const cas = src.dashStats?.casualties ?? sumTolls(src.incidents.filter((i) => !i.archived));

  const deployed = src.units.filter((u) => u.dispo === "deployed");
  const ready = src.units.filter((u) => u.dispo === "ready");
  const eff = (list: Pick<Unit, "eff">[]) => list.reduce((n, u) => n + Math.max(0, u.eff ?? 0), 0);

  // Seuls les établissements qui ont déclaré leur occupation comptent : un
  // hôpital « non renseigné » n'est pas un hôpital vide.
  const declared = src.hospitals.filter((h) => h.reportedAt);
  const lits = declared.reduce((n, h) => n + Math.max(0, h.lits), 0);
  const occ = declared.reduce((n, h) => n + Math.max(0, h.occ), 0);

  const moves = (status: TransportMovement["status"]) => src.movements.filter((m) => m.status === status).length;
  const o = src.board ?? null;
  // La main courante arrive la plus récente d'abord ; le résumé la lit dans
  // l'ordre du temps, comme on la lirait sur papier.
  const decisions = (o?.journal ?? [])
    .filter((e) => e.kind === "decision")
    .reverse()
    .map((e) => ({ time: formatDayTime(e.at, "fr"), author: e.authorName || e.author, decision: e.text }));
  return {
    planLevel: src.alertLevel,
    casualties: cas,
    units: { engaged: deployed.length, available: ready.length },
    personnel: { engaged: eff(deployed), available: eff(ready) },
    convoys: { enRoute: moves("en_route"), planned: moves("planned") },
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
