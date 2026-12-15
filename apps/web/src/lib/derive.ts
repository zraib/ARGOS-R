// ============================================================================
// ARGOS — dérivations d'affichage
// Dates d'incident, filtre « incident actif », détail d'un établissement (lits
// par service lus sur ses services déclarés), bilan humain par type d'incident.
// Rien n'y est fabriqué : une valeur sans source n'est pas calculée.
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import type { Hospital, Incident, IncidentType } from "@/lib/types";
import { addTolls, sumTolls, tollOf, type Toll } from "@/lib/casualties";
import { occBarClass } from "@/lib/helpers";
import { formatDate, formatDateTime, formatPercent, formatTime, formatWhen } from "@/lib/i18n/format";
import { hospitalServices, type WardLike } from "@/lib/wards";

// ============================================================================
// Dates d'incident robustes — jamais « Invalid Date » à l'écran
// ----------------------------------------------------------------------------
// Le champ historique `time` porte tantôt une heure « HH:MM » (jeu de
// démonstration, API), tantôt un horodatage ISO. Un `new Date("14:35")` était
// invalide : les listes affichaient « Invalid Date » et les tris comparaient
// des NaN. L'horodatage du serveur (`createdAt`) passe d'abord : l'heure seule
// d'un incident déclaré la veille se lirait comme celle du jour. Ordre de
// résolution : createdAt → time → updatedAt ; sans `createdAt`, une heure seule
// vaut « aujourd'hui à HH:MM » pour le tri et n'est affichée que comme heure.
// Sans champ exploitable : « — ».
// ============================================================================

export interface DatedLike {
  time?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

const HEURE_SEULE = /^(\d{1,2}):(\d{2})$/;
const JOUR_RELATIF = /^J-(\d{1,3})(?:\s+(\d{1,2}):(\d{2}))?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Lecture stricte : « HH:MM », « J-n » (n jours avant aujourd'hui, jeu de
 * démonstration) ou un horodatage ISO. Tout le reste est rejeté — Chrome
 * accepte des chaînes comme « J-1 » dans `new Date()` et en fait une date à
 * minuit, ce qui affichait « 00:00 » à la place de l'étiquette d'origine.
 */
function parseDateCandidate(raw: string | null | undefined): { date: Date; hourOnly: boolean } | null {
  if (!raw) return null;
  const v = raw.trim();
  const hm = HEURE_SEULE.exec(v);
  if (hm) {
    const d = new Date();
    d.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
    return { date: d, hourOnly: true };
  }
  const rel = JOUR_RELATIF.exec(v);
  if (rel) {
    const d = new Date();
    d.setDate(d.getDate() - Number(rel[1]));
    d.setHours(rel[2] ? Number(rel[2]) : 0, rel[3] ? Number(rel[3]) : 0, 0, 0);
    return { date: d, hourOnly: false };
  }
  if (!ISO_DATE.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : { date: d, hourOnly: false };
}

function resolveIncidentDate(inc: DatedLike | null | undefined): { date: Date; hourOnly: boolean } | null {
  if (!inc) return null;
  return (
    parseDateCandidate(inc.createdAt) ??
    parseDateCandidate(inc.time) ??
    parseDateCandidate(inc.updatedAt)
  );
}

/** Étiquette brute quand aucun champ n'est une date : on montre ce qui a été saisi plutôt qu'un tiret. */
function rawLabel(inc: DatedLike | null | undefined): string {
  const raw = inc?.time?.trim();
  return raw ? raw : "—";
}

/** Date VALIDE d'un incident ou sous-incident, ou `null` si aucun champ n'est exploitable. */
export function getIncidentDate(inc: DatedLike | null | undefined): Date | null {
  return resolveIncidentDate(inc)?.date ?? null;
}

/** Date et heure lisibles ; une source « HH:MM » seule reste une heure. Jamais « Invalid Date ». */
export function formatIncidentTime(inc: DatedLike | null | undefined, opts?: { withTime?: boolean }): string {
  const r = resolveIncidentDate(inc);
  if (!r) return rawLabel(inc);
  if (r.hourOnly) return formatTime(r.date);
  return opts?.withTime === false ? formatDate(r.date) : formatDateTime(r.date);
}

/** Pour les listes : l'heure si l'incident est du jour, le jour et l'heure sinon. */
export function formatIncidentWhen(inc: DatedLike | null | undefined): string {
  const r = resolveIncidentDate(inc);
  if (!r) return rawLabel(inc);
  // Un jour relatif sans heure (« J-1 ») garde son étiquette : « 00:00 » serait une invention.
  if (!inc?.createdAt && JOUR_RELATIF.test(inc?.time?.trim() ?? "") && !/\d:\d\d/.test(inc?.time ?? "")) return rawLabel(inc);
  return r.hourOnly ? formatTime(r.date) : formatWhen(r.date);
}

/** Tri stable du plus récent au plus ancien ; les dates invalides vont en fin de liste. */
export function compareIncidentDate(a: DatedLike | null | undefined, b: DatedLike | null | undefined): number {
  const ta = getIncidentDate(a)?.getTime();
  const tb = getIncidentDate(b)?.getTime();
  if (ta === undefined && tb === undefined) return 0;
  if (ta === undefined) return 1;
  if (tb === undefined) return -1;
  return tb - ta;
}

/**
 * Source UNIQUE du filtre « incident actif » — tableau de bord, conscience
 * situationnelle, instantané du Copilot : non fermé ET non archivé. Les trois
 * écrans comptaient chacun à leur façon et affichaient trois totaux différents.
 */
export function isActiveIncident(i: { st?: string; archived?: boolean } | null | undefined): boolean {
  return i != null && i.st !== "closed" && !i.archived;
}

export function filterActiveIncidents<T extends { st?: string; archived?: boolean }>(list: T[]): T[] {
  return list.filter(isActiveIncident);
}

/**
 * Incident dont on peut simuler le panache : non archivé, avec une fiche NRBC
 * de famille chimique. C'est la liste du simulateur ; les compteurs qui
 * l'annoncent (accueil, page Simulation) en retiennent les incidents actifs.
 */
export function isPlumeCandidate(i: { archived?: boolean; nrbc?: { family?: string } | null } | null | undefined): boolean {
  return i != null && !i.archived && i.nrbc?.family === "C";
}

/** Type d'incident que le simulateur de feu sait reprendre. */
export const isFireType = (type: string): boolean => /wildfire|fire|feu|incendie/i.test(type);

/** Type d'incident que le simulateur de crue sait reprendre. */
export const isFloodType = (type: string): boolean => /flood|inond|crue/i.test(type);

/**
 * Incident qu'au moins un simulateur sait reprendre : panache chimique, feu ou
 * crue. C'est le second chiffre de la section Simulation sur l'accueil.
 */
export function isSimulable(i: { type: string; archived?: boolean; nrbc?: { family?: string } | null }): boolean {
  return isPlumeCandidate(i) || isFireType(i.type) || isFloodType(i.type);
}

// ============================================================================
// Détail d'un établissement : lits par service
// ----------------------------------------------------------------------------
// Les lits par service viennent des services déclarés (`/hospitals/:id/wards`,
// voir lib/wards.ts) : l'ancienne répartition par parts fixes, les listes de
// soignants et le parc de véhicules fabriqués à partir de l'identifiant ont été
// retirés — aucune route ne sert encore ni les soignants nommés ni le détail
// des véhicules d'un établissement.
// ============================================================================

export interface BedService {
  name: string;
  total: string;
  occ: string;
  pct: string;
  pctNum: number;
  barCls: string;
}
/**
 * Lits par service (services déclarés) d'un établissement. Ses hôpitaux de
 * campagne ont leur propre panneau, tenu par le serveur (ADR 0027).
 */
export function hospitalDetail(h: Hospital, wards: readonly WardLike[] | undefined, t: Dict) {
  const beds: BedService[] = hospitalServices(h, wards).map((r): BedService => ({
    name: r.key === "rea" ? t.icu : r.name,
    total: String(r.total),
    occ: String(r.occ),
    pct: formatPercent(r.pct),
    pctNum: r.pct,
    barCls: occBarClass(r.pct),
  }));

  return { beds };
}

// ============================================================================
// Palette sémantique · types d'incident → couleur hex
// Source unique (UI Bilan humain, bloc Incidents, modales, SA Panel)
// ============================================================================
export const INCIDENT_TYPE_COLORS: Record<IncidentType | string, string> = {
  earthquake: "#F87171",
  flood: "#3B82F6",
  wildfire: "#F59E0B",
  landslide: "#CA8A04",
  epidemic: "#EC4899",
  industrial: "#A855F7",
  nrbc: "#A855F7",
  cbrn: "#A855F7",
  chemical: "#A855F7",
};

export function incidentColor(type: string): string {
  return INCIDENT_TYPE_COLORS[type] ?? "#4B5563";
}

// ============================================================================
// Bilan humain consolidé — la lecture d'un bilan est dans `lib/casualties.ts`
// ============================================================================

/** Une ligne agrégée PAR TYPE d'incident (pour la colonne par type). */
export interface CasualtyPerType extends Toll {
  type: string;
}

export interface CasualtyAggregate {
  byType: CasualtyPerType[];
  topImpact: Array<{ incident: Incident; impact: number }>;
  totals: Toll;
}

/**
 * Agrège les bilans des incidents non archivés, comme le serveur le fait pour
 * `GET /dashboard/stats`. Les totaux, la répartition par type et les incidents
 * les plus lourds sortent de la même liste et de la même lecture (`tollOf`) :
 * ils s'additionnent.
 */
export function aggregateCasualties(incidents: Incident[]): CasualtyAggregate {
  const list = incidents.filter((i) => !i.archived);
  const byType = new Map<string, CasualtyPerType>();
  const topImpact: Array<{ incident: Incident; impact: number }> = [];
  for (const incident of list) {
    const t = tollOf(incident.type, incident.casualties);
    if (t.total > 0) topImpact.push({ incident, impact: t.total });
    const cur = byType.get(incident.type);
    byType.set(incident.type, { type: incident.type, ...(cur ? addTolls(cur, t) : t) });
  }
  return {
    byType: [...byType.values()].sort((a, b) => b.total - a.total),
    topImpact: topImpact.sort((a, b) => b.impact - a.impact),
    totals: sumTolls(list),
  };
}

