// ============================================================================
// IRIS — triage de masse : types du contrat et lectures pures de l'écran
//
// Les points de tri et les fiches viennent de `/triage` (ADR 0021, 0048) ; ce
// fichier ne fait que les compter, les ranger et les filtrer. Ce qu'on peut
// faire d'une fiche ou d'un point, le serveur le dit avec elle (`gestures`,
// `canKeep`, `opensFor`) : l'écran ne rejuge rien.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];
/** Le tableau tel que `/triage` le sert. */
export type TriageBoardView = Schemas["TriageBoardView"];
export type TriagePoint = Schemas["TriagePointView"];
export type TriageVictim = Schemas["TriageVictimView"];
export type TriageEvent = Schemas["TriageEvent"];
export type TriageColor = Schemas["TriageColor"];
export type TriageStage = Schemas["TriageStage"];
/** Un établissement où demander un lit, avec ce qui aide à choisir. */
export type BedOption = Schemas["BedOption"];
export type TriageGesture = TriageVictim["gestures"][number];
/** Ce qu'un compte sert en ouvrant un point : une opération, ou son hôpital de campagne. */
export type TriagePlace = TriageBoardView["opensFor"][number];
export type BedSiteKind = BedOption["kind"];
/** Les gestes qui déplacent la victime. */
export type TriageMove = "depart" | "arrive" | "return" | "admit" | "release";

/** Ordre de priorité de prise en charge : du plus urgent au décès constaté. */
export const COLOR_ORDER: readonly TriageColor[] = ["red", "yellow", "green", "black"];

/** Ordre du parcours : sur site, en évacuation, admise, laissée libre ; morte, à la morgue. */
export const STAGE_ORDER: readonly TriageStage[] = ["site", "evacuating", "hospital", "released", "morgue"];

/** Bornes du serveur (`TRIAGE_LIMITS`). */
export const TRIAGE_LIMITS = { tag: 20, name: 120, note: 300, reason: 200 } as const;

const zero = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** Nombre de fiches par catégorie. */
export function countByColor(list: readonly Pick<TriageVictim, "color">[]): Record<TriageColor, number> {
  const out = zero(COLOR_ORDER);
  for (const v of list) out[v.color] += 1;
  return out;
}

/** Nombre de fiches par étape du parcours. */
export function countByStage(list: readonly Pick<TriageVictim, "stage">[]): Record<TriageStage, number> {
  const out = zero(STAGE_ORDER);
  for (const v of list) out[v.stage] += 1;
  return out;
}

/** Ce qu'une carte de point de tri affiche : les victimes triées là, et celles qui y sont encore. */
export interface PointSummary {
  total: number;
  byColor: Record<TriageColor, number>;
  /** Encore au point (sur site). */
  onSite: number;
}

export function pointSummary(pointId: string, list: readonly TriageVictim[]): PointSummary {
  const here = list.filter((v) => v.pointId === pointId);
  return { total: here.length, byColor: countByColor(here), onSite: here.filter((v) => v.stage === "site").length };
}

/** Texte sans accents ni casse, pour la recherche. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export interface VictimFilter {
  color: "all" | TriageColor;
  stage: "all" | TriageStage;
  /** Un point de tri, ou tous. */
  pointId: "all" | string;
  /** Recherche libre : étiquette, destination, observation. */
  query: string;
}

export const NO_FILTER: VictimFilter = { color: "all", stage: "all", pointId: "all", query: "" };

/** Les fiches qui répondent au filtre, dans l'ordre servi. */
export function filterVictims(list: readonly TriageVictim[], f: VictimFilter): TriageVictim[] {
  const q = plain(f.query.trim());
  return list.filter(
    (v) =>
      (f.color === "all" || v.color === f.color) &&
      (f.stage === "all" || v.stage === f.stage) &&
      (f.pointId === "all" || v.pointId === f.pointId) &&
      (!q || plain(`${v.tag} ${v.id} ${v.destination} ${v.bed?.nom ?? ""} ${v.note}`).includes(q)),
  );
}

/** Le filtre réduit-il la liste ? */
export function filtering(f: VictimFilter): boolean {
  return f.color !== "all" || f.stage !== "all" || f.pointId !== "all" || f.query.trim() !== "";
}

/** Clé de comparaison d'une étiquette ou d'un nom, comme le serveur : blancs ramenés à un, casse ignorée. */
export const tagKey = (s: string) => s.replace(/\s+/g, " ").trim().toLocaleUpperCase("fr");

/** La fiche qui porte déjà cette étiquette, s'il y en a une. */
export function tagTaken(list: readonly TriageVictim[], tag: string): TriageVictim | null {
  const key = tagKey(tag);
  return key ? list.find((v) => tagKey(v.tag) === key) ?? null : null;
}

/** Un point ouvert porte-t-il déjà ce nom (hors le point `except`) ? */
export function pointNameTaken(points: readonly TriagePoint[], name: string, except?: string): boolean {
  const key = tagKey(name);
  return key !== "" && points.some((p) => p.id !== except && p.open && tagKey(p.name) === key);
}

/** Les catégories proposées au nouveau tri : pas de décès en route (la victime revient d'abord au point). */
export function retriageColors(v: Pick<TriageVictim, "stage">): readonly TriageColor[] {
  return v.stage === "evacuating" ? COLOR_ORDER.filter((c) => c !== "black") : COLOR_ORDER;
}

// --- ce que servent les points --------------------------------------------------

/** L'opération ou l'hôpital de campagne servi, avec son nom tel que le serveur le donne. */
export interface ServedPlace extends TriagePlace {
  /** Fiches triées à ses points. */
  count: number;
}

export const placeKey = (p: Pick<TriagePlace, "kind" | "id">): string => `${p.kind}:${p.id}`;

/** Ce que sert un point ; `null` pour un point d'avant l'ADR 0048, qui ne servait rien de nommé. */
export function placeOf(p: Pick<TriagePoint, "incidentId" | "fieldHospitalId" | "serves">): TriagePlace | null {
  if (p.fieldHospitalId) return { kind: "field_hospital", id: p.fieldHospitalId, nom: p.serves ?? p.fieldHospitalId };
  return p.incidentId ? { kind: "incident", id: p.incidentId, nom: p.serves ?? p.incidentId } : null;
}

/** Les opérations d'abord, puis les hôpitaux de campagne ; dans chaque famille, le plus de fiches en tête. */
export function placesServed(board: Pick<TriageBoardView, "points" | "victims">): ServedPlace[] {
  const out = new Map<string, ServedPlace>();
  const at = new Map<string, string>();
  for (const p of board.points) {
    const place = placeOf(p);
    if (!place) continue;
    const key = placeKey(place);
    at.set(p.id, key);
    if (!out.has(key)) out.set(key, { ...place, count: 0 });
  }
  for (const v of board.victims) {
    const place = out.get(at.get(v.pointId) ?? "");
    if (place) place.count += 1;
  }
  return [...out.values()].sort((a, b) => (a.kind === b.kind ? b.count - a.count || a.nom.localeCompare(b.nom) : a.kind === "incident" ? -1 : 1));
}

/** Le tableau réduit à une opération ou à un hôpital de campagne : ses points, et les fiches qui y ont été triées. */
export function boardOf(board: TriageBoardView, place: Pick<TriagePlace, "kind" | "id"> | null): TriageBoardView {
  if (!place) return board;
  const points = board.points.filter((p) => (place.kind === "incident" ? p.incidentId === place.id : p.fieldHospitalId === place.id));
  const ids = new Set(points.map((p) => p.id));
  return { ...board, points, victims: board.victims.filter((v) => ids.has(v.pointId)) };
}

// --- le lit -------------------------------------------------------------------------

/** Au-delà, une demande sans réponse retarde le départ : on la montre. */
export const BED_LATE_MIN = 10;

/** Depuis combien de minutes la demande attend une réponse ; `null` si elle n'attend rien. */
export function bedWaitMin(v: Pick<TriageVictim, "bed">, now: number): number | null {
  if (v.bed?.state !== "asked") return null;
  const at = Date.parse(v.bed.at);
  return Number.isNaN(at) ? null : Math.max(0, Math.floor((now - at) / 60_000));
}

/** Ce qu'un établissement voit venir : à qui répondre, qui est en route, qui est attendu, qui est arrivé. */
export interface Arrivals {
  asked: TriageVictim[];
  coming: TriageVictim[];
  expected: TriageVictim[];
  admitted: TriageVictim[];
}

/** Les demandes les plus anciennes d'abord ; les arrivées, la dernière d'abord. */
export function arrivalsOf(victims: readonly TriageVictim[], kind: BedSiteKind, id: string): Arrivals {
  const here = (s: { kind: string; id: string } | undefined) => s?.kind === kind && s.id === id;
  const out: Arrivals = { asked: [], coming: [], expected: [], admitted: [] };
  for (const v of victims) {
    if (here(v.bed)) (v.bed!.state === "asked" ? out.asked : v.stage === "evacuating" ? out.coming : out.expected).push(v);
    // Admise à l'entrée d'un hôpital de campagne, elle n'y est pas « arrivée » d'ailleurs, mais elle y est.
    else if (v.stage === "hospital" && here(v.admitted)) out.admitted.push(v);
  }
  const byRequest = (a: TriageVictim, b: TriageVictim) => (a.bed?.at ?? "").localeCompare(b.bed?.at ?? "");
  out.asked.sort(byRequest);
  out.coming.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  out.expected.sort(byRequest);
  out.admitted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return out;
}

const madeIn = (v: Pick<TriageVictim, "stage" | "admitted">, kind: BedSiteKind, id: string) => v.stage === "hospital" && v.admitted?.kind === kind && v.admitted.id === id;
const entrustable = (v: Pick<TriageVictim, "gestures">) => v.gestures.includes("entrust");

/** Constatés morts dans cet établissement ou à son entrée : leur corps attend une morgue (ADR 0070). */
export function bodiesWaiting(board: Pick<TriageBoardView, "points" | "victims">, kind: BedSiteKind, id: string): TriageVictim[] {
  const entry = new Set(kind === "field_hospital" ? board.points.filter((p) => p.fieldHospitalId === id).map((p) => p.id) : []);
  return board.victims.filter((v) => v.color === "black" && entrustable(v) && (madeIn(v, kind, id) || (v.stage === "site" && entry.has(v.pointId))));
}

/** Suivis au tri et soignés dans cet établissement : si l'un meurt, son décès se déclare sur sa fiche. */
export const patientsOf = (victims: readonly TriageVictim[], kind: BedSiteKind, id: string): TriageVictim[] =>
  victims.filter((v) => v.color !== "black" && entrustable(v) && madeIn(v, kind, id));

// --- le parcours et l'historique ------------------------------------------------------

/** Les quatre temps d'une évacuation : triée, lit réservé, en route, admise. */
export type PathStep = "tagged" | "bed" | "route" | "admitted";
export interface PathMark {
  step: PathStep;
  state: "done" | "now" | "todo";
  /** L'heure où ce temps a été atteint. */
  at?: string;
}

const lastAt = (v: Pick<TriageVictim, "history">, is: (e: TriageEvent) => boolean) => v.history.filter(is).at(-1)?.at;

/** Où en est la victime sur ce parcours ; rien pour un décès constaté ni une victime laissée libre. */
export function pathOf(v: Pick<TriageVictim, "color" | "stage" | "bed" | "triagedAt" | "history">): PathMark[] {
  if (v.color === "black" || v.stage === "released" || v.stage === "morgue") return [];
  // Un second départ (d'un hôpital de campagne) recommence le parcours au lit.
  const arrived = v.stage === "hospital" && !v.bed;
  const gone = v.stage === "evacuating" || arrived;
  const reserved = gone || v.bed?.state === "reserved";
  const marks: PathMark[] = [
    { step: "tagged", state: "done", at: v.triagedAt },
    { step: "bed", state: reserved ? "done" : "now", at: reserved ? lastAt(v, (e) => e.kind === "bed_reserved") : undefined },
    { step: "route", state: gone ? "done" : reserved ? "now" : "todo", at: gone ? lastAt(v, (e) => e.stage === "evacuating") : undefined },
    { step: "admitted", state: arrived ? "done" : gone ? "now" : "todo", at: arrived ? lastAt(v, (e) => e.stage === "hospital") : undefined },
  ];
  return marks.map((k) => (k.at ? k : { step: k.step, state: k.state }));
}

/** Une ligne de l'historique : le geste, et s'il confirme la catégorie d'avant (nouveau tri sans changement). */
export interface HistoryRow {
  e: TriageEvent;
  confirmed: boolean;
}

/** Les gestes d'une fiche, du plus récent au plus ancien. */
export function historyRows(v: Pick<TriageVictim, "history">): HistoryRow[] {
  let before: TriageColor | undefined;
  const rows = v.history.map((e) => {
    const confirmed = e.kind === "retriaged" && e.color !== undefined && e.color === before;
    if (e.color) before = e.color;
    return { e, confirmed };
  });
  return rows.reverse();
}
