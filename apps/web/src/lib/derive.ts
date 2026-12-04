// ============================================================================
// ARGOS — dérivations d'affichage
// Dates d'incident, filtre « incident actif », détail d'un établissement (lits
// par service lus sur ses services déclarés), bilan humain par type d'incident.
// Rien n'y est fabriqué : une valeur sans source n'est pas calculée.
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import type { BadgeType } from "@/components/ui/Badge";
import type { DashStats, FieldHospital, Hospital, HospitalKind, Incident, IncidentType } from "@/lib/types";
import { occBarClass, sharePct } from "@/lib/helpers";
import { formatDate, formatDateTime, formatPercent, formatTime } from "@/lib/i18n/format";
import { fieldKind } from "@/lib/hospitals";
import { hospitalServices, type WardLike } from "@/lib/wards";

// ============================================================================
// Dates d'incident robustes — jamais « Invalid Date » à l'écran
// ----------------------------------------------------------------------------
// Le champ historique `time` porte tantôt une heure « HH:MM » (jeu de
// démonstration, API), tantôt un horodatage ISO. Un `new Date("14:35")` était
// invalide : les listes affichaient « Invalid Date » et les tris comparaient
// des NaN. Ordre de résolution : time → datetime → createdAt → updatedAt ;
// une heure seule vaut « aujourd'hui à HH:MM » pour le tri et n'est affichée
// que comme heure (pas de date inventée). Sans champ exploitable : « — ».
// ============================================================================

export interface DatedLike {
  time?: string | null;
  datetime?: string | null;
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
    parseDateCandidate(inc.time) ??
    parseDateCandidate(inc.datetime) ??
    parseDateCandidate(inc.createdAt) ??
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

/** Heure « HH:MM » pour les listes. */
export function formatIncidentHour(inc: DatedLike | null | undefined): string {
  const r = resolveIncidentDate(inc);
  if (!r) return rawLabel(inc);
  // Un jour relatif sans heure (« J-1 ») garde son étiquette : « 00:00 » serait une invention.
  if (JOUR_RELATIF.test(inc?.time?.trim() ?? "") && !/\d:\d\d/.test(inc?.time ?? "")) return rawLabel(inc);
  return formatTime(r.date);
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
// Détail d'un établissement : lits par service et hôpitaux de campagne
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
export interface FieldCard {
  nom: string;
  /** Catégorie (campagne militaire / campagne civile) pour le symbole. */
  kind: HospitalKind;
  cap: string;
  depuis: string;
  pct: string;
  pctNum: number;
  barCls: string;
  badgeType: BadgeType;
  badgeLabel: string;
}

/** Lits par service (services déclarés) et hôpitaux de campagne rattachés à un établissement. */
export function hospitalDetail(h: Hospital, fieldHosps: FieldHospital[], wards: readonly WardLike[] | undefined, t: Dict) {
  const beds: BedService[] = hospitalServices(h, wards).map((r): BedService => ({
    name: r.key === "rea" ? t.icu : r.name,
    total: String(r.total),
    occ: String(r.occ),
    pct: formatPercent(r.pct),
    pctNum: r.pct,
    barCls: occBarClass(r.pct),
  }));

  const fields: FieldCard[] = fieldHosps
    .filter((f) => f.hid === h.id)
    .map((f) => {
      const pct = sharePct(f.occ, f.cap) ?? 0;
      return {
        nom: f.nom,
        kind: fieldKind(f),
        cap: String(f.cap),
        depuis: f.depuis,
        pct: formatPercent(pct),
        pctNum: pct,
        barCls: occBarClass(pct),
        badgeType: f.statut === "op" ? "active" : "on_hold",
        badgeLabel: f.statut === "op" ? t.op_ok : t.op_partial,
      };
    });

  return { beds, fields };
}

// ============================================================================
// Classification sémantique des types d'incident pour l'affichage bilan
// humain (4 catégories : trauma classique / épidémie / NRBC / mixte inconnu)
// ============================================================================
// Un même type peut avoir des alias historiques :
//   CBRN ↔ NRBC ↔ chemical ↔ industrial (tous = HAZMAT)
//   epidemic ↔ pandemie / maladie (tous = BIOLOGIQUE)
// ============================================================================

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
// Bilan humain · dimensions sémantiques par type d'incident
// ============================================================================
// - trauma (séisme/inondation/feu/accident routier…) : injured = blessés
// - epidemic                               : infected (injured alias retro)
// - hazmat (nrbc / industrial / chimique) : contaminated + exposed
//                                            (injured alias retro contaminated)
// ============================================================================

/** Une dimension bilan humain avec sa couleur hex. */
export interface CasualtyDim {
  key: "dead" | "injured" | "missing" | "rescued" | "infected" | "exposed" | "contaminated";
  label: string;
  value: number;
  color: {
    /** ex: "text-pink-600 dark:text-pink-400" */
    text: string;
    /** ex: "bg-pink-500/10" */
    bg: string;
    /** ex: "border-t-pink-500/50" */
    br: string;
    /** hex (pour bg inline chips) */
    hex: string;
  };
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
  kpis: CasualtyDim[];
  flags: { hasEpidemic: boolean; hasNrb: boolean; hasTrauma: boolean };
}

/**
 * Agrège les victimes des incidents + DashStats vers une structure
 * sémantique unique (1 appel useMemo côté UI).
 *
 * @param incidents Liste des incidents du store.
 * @param dashStats Stats globales API (champs casualties optionnels).
 * @param topLimit Nombre max d'incidents dans topImpact.
 * @param perTypeLimit Nombre max de types dans byType.
 */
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

  // Candidates sémantiques (hors décès, triées par priorité)
  const candidates: CasualtyDim[] = [];
  const pushDim = (
    key: CasualtyDim["key"],
    label: string,
    value: number,
    text: string,
    bg: string,
    br: string,
    hex: string,
  ) => candidates.push({ key, label, value, color: { text, bg, br, hex } });

  if (hasEpi) pushDim("infected", "Infectés", aggTotals.infected, "text-pink-600 dark:text-pink-400", "bg-pink-500/10", "border-t-pink-500/50", "#EC4899");
  if (hasNrb) pushDim("contaminated", "Contaminés", aggTotals.contaminated, "text-purple-600 dark:text-purple-400", "bg-purple-500/10", "border-t-purple-500/50", "#A855F7");
  if (hasNrb) pushDim("exposed", "Exposés", aggTotals.exposed, "text-indigo-600 dark:text-indigo-400", "bg-indigo-500/10", "border-t-indigo-500/50", "#6366F1");
  if (aggTotals.injured > 0 || !hasEpi) {
    const label = "Blessés";
    pushDim("injured", label, aggTotals.injured, "text-or-500", "bg-or-500/10", "border-t-or-500/50", "#F59E0B");
  }
  pushDim("missing", "Disparus", aggTotals.missing, "text-gray-600 dark:text-rdia-300", "bg-gray-500/10", "border-t-gray-400/50", "#64748B");
  pushDim("rescued", "Secourus", aggTotals.rescued, "text-green-600 dark:text-green-400", "bg-green-500/10", "border-t-green-500/50", "#10B981");

  // Toujours 1er KPI = Décès
  const deadKpi: CasualtyDim = {
    key: "dead", label: "Décès", value: aggTotals.dead,
    color: { text: "text-red-700 dark:text-danger-400", bg: "bg-danger-500/10", br: "border-t-danger-500/50", hex: "#EF4444" },
  };
  // Six KPI SYSTÉMATIQUES, toujours affichés (un zéro se lit en retrait) dans
  // l'ordre métier ARGOS : Décès → Contaminés → Infectés → Blessés → Disparus →
  // Secourus ; « Exposés » s'ajoute en septième dès qu'il est non nul.
  const dim = (key: CasualtyDim["key"], label: string, value: number, text: string, bg: string, br: string, hex: string): CasualtyDim =>
    candidates.find((c) => c.key === key) ?? { key, label, value, color: { text, bg, br, hex } };
  const contamKpi = dim("contaminated", "Contaminés", aggTotals.contaminated, "text-purple-600 dark:text-purple-400", "bg-purple-500/10", "border-t-purple-500/50", "#A855F7");
  const infectKpi = dim("infected", "Infectés", aggTotals.infected, "text-pink-600 dark:text-pink-400", "bg-pink-500/10", "border-t-pink-500/50", "#EC4899");
  const blessesKpi = dim("injured", "Blessés", aggTotals.injured, "text-or-500", "bg-or-500/10", "border-t-or-500/50", "#F59E0B");
  const disparusKpi = dim("missing", "Disparus", aggTotals.missing, "text-gray-600 dark:text-rdia-300", "bg-gray-500/10", "border-t-gray-400/50", "#64748B");
  const secourusKpi = dim("rescued", "Secourus", aggTotals.rescued, "text-green-600 dark:text-green-400", "bg-green-500/10", "border-t-green-500/50", "#10B981");
  const exposedKpi = candidates.find((c) => c.key === "exposed");
  const kpis = exposedKpi && exposedKpi.value > 0
    ? [deadKpi, contamKpi, infectKpi, blessesKpi, disparusKpi, secourusKpi, exposedKpi]
    : [deadKpi, contamKpi, infectKpi, blessesKpi, disparusKpi, secourusKpi];

  return {
    byType: sortedTypes,
    topImpact: sortedTop,
    totals: aggTotals,
    kpis,
    flags,
  };
}

/**
 * Retourne la dimension PRINCIPALE + chips détails sémantiques pour un type
 * d'incident (utilisée dans les lignes « par type » de la tuile casualties).
 */
export function semanticChipsForType(
  r: CasualtyPerType,
): { main?: { label: string; v: number; hex: string }; secondary: Array<{ label: string; v: number; hex: string }> } {
  const secondary: Array<{ label: string; v: number; hex: string }> = [];
  if (r.dead > 0) secondary.push({ label: "Décès", v: r.dead, hex: "#EF4444" });

  let main: { label: string; v: number; hex: string } | undefined;
  const kind = casualtyKind(r.type);

  if (kind === "epidemic") {
    if (r.infected > 0) main = { label: "Infectés", v: r.infected, hex: "#EC4899" };
    if (r.injured > 0) secondary.push({ label: "Blessés", v: r.injured, hex: "#F59E0B" });
    if (r.exposed > 0) secondary.push({ label: "Exposés", v: r.exposed, hex: "#6366F1" });
  } else if (kind === "hazmat") {
    if (r.contaminated > 0) main = { label: "Contaminés", v: r.contaminated, hex: "#A855F7" };
    else if (r.exposed > 0) main = { label: "Exposés", v: r.exposed, hex: "#6366F1" };
    if (r.injured > 0 && (!main || main.v !== r.injured)) {
      secondary.push({ label: "Blessés", v: r.injured, hex: "#F59E0B" });
    }
    if (r.exposed > 0 && r.contaminated > 0) {
      // exposé déjà en main → doublon évité ci-dessus
    }
  } else {
    if (r.injured > 0) {
      if (!main) main = { label: "Blessés", v: r.injured, hex: "#F59E0B" };
      else secondary.push({ label: "Blessés", v: r.injured, hex: "#F59E0B" });
    }
  }

  if (r.missing > 0) secondary.push({ label: "Disparus", v: r.missing, hex: "#64748B" });
  return { main, secondary };
}

