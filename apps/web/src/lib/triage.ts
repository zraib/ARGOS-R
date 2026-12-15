// ============================================================================
// IRIS — triage de masse : types du contrat et lectures pures de l'écran
//
// Les points de tri et les fiches viennent de `/triage` (ADR 0021) ; ce
// fichier ne fait que les compter, les filtrer et dire quels gestes une fiche
// permet, sans état. Les règles qui comptent sont celles du serveur : l'écran
// ne propose que ce que le serveur acceptera.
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

/** Ordre de priorité de prise en charge : du plus urgent au décès constaté. */
export const COLOR_ORDER: readonly TriageColor[] = ["red", "yellow", "green", "black"];

/** Ordre du parcours : sur site, en évacuation, admise, laissée libre. */
export const STAGE_ORDER: readonly TriageStage[] = ["site", "evacuating", "hospital", "released"];

/** Passages permis, le geste attendu d'abord. Même table que le serveur (`STAGE_MOVES`). */
export const STAGE_MOVES: Readonly<Record<TriageStage, readonly TriageStage[]>> = {
  site: ["evacuating", "released"],
  evacuating: ["hospital", "site"],
  hospital: [],
  released: [],
};

/** Bornes du serveur (`TRIAGE_LIMITS`). */
export const TRIAGE_LIMITS = { tag: 20, name: 120, destination: 120, note: 300 } as const;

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
      (!q || plain(`${v.tag} ${v.id} ${v.destination} ${v.note}`).includes(q)),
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

/** Les déplacements que l'écran propose : aucun pour un décès constaté ni une fois la victime partie. */
export function nextStages(v: Pick<TriageVictim, "stage" | "color">): readonly TriageStage[] {
  return v.color === "black" ? [] : STAGE_MOVES[v.stage];
}

/** Un nouveau tri se fait sur site ou en évacuation. */
export function canRetriage(v: Pick<TriageVictim, "stage">): boolean {
  return v.stage === "site" || v.stage === "evacuating";
}

/** Les catégories proposées au nouveau tri : pas de décès en route (la victime revient d'abord au point). */
export function retriageColors(v: Pick<TriageVictim, "stage">): readonly TriageColor[] {
  return v.stage === "evacuating" ? COLOR_ORDER.filter((c) => c !== "black") : COLOR_ORDER;
}

/** Destinations déjà employées, les plus fréquentes d'abord : suggestions de saisie. */
export function knownDestinations(list: readonly Pick<TriageVictim, "destination">[]): string[] {
  const seen = new Map<string, { label: string; n: number }>();
  for (const v of list) {
    const t = v.destination.trim();
    if (!t) continue;
    const k = t.toLowerCase();
    const e = seen.get(k);
    if (e) e.n += 1;
    else seen.set(k, { label: t, n: 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((e) => e.label);
}

/** Le nom d'un point, ou son identifiant s'il n'est plus servi. */
export function pointName(points: readonly Pick<TriagePoint, "id" | "name">[], id: string): string {
  return points.find((p) => p.id === id)?.name ?? id;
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
