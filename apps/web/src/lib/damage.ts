// ============================================================================
// ARGOS — relevé des dommages : types du contrat et lectures pures de l'écran
//
// Les fiches viennent de `/damage` (ADR 0019, 0092) ; ce fichier les compte, les
// filtre et les ordonne pour l'écran, et dit ce que chaque constat appelle :
// des familles à reloger, un bâtiment à isoler, une route à barrer puis à
// rétablir. Sans état.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { haversineKm } from "@/lib/map/routing";
import type { LngLat } from "@/lib/map/vue";
import { within, type TracingView } from "@/lib/tracings";

type Schemas = components["schemas"];
/** Le relevé tel que `/damage` le sert. */
export type DamageBoardView = Schemas["DamageBoardView"];
export type DamageAssessment = Schemas["DamageAssessmentView"];
export type DamageEvaluation = Schemas["DamageEvaluation"];
export type Habitability = Schemas["Habitability"];
export type DamageGrade = Schemas["DamageGrade"];
export type DamageKind = DamageAssessment["kind"];
export type ArrivalsView = Schemas["ArrivalsView"];
export type ArrivalView = Schemas["ArrivalView"];

export const DAMAGE_KINDS = ["housing", "public", "health", "road", "network", "other"] as const satisfies readonly DamageKind[];
/** Bornes du serveur (`DAMAGE_LIMITS`). */
export const DAMAGE_LIMITS = { building: 120, zone: 120, note: 500, displaced: 10_000 } as const;

/** Une route se dit coupée, un réseau hors service, une maison inhabitable : les mots suivent la nature. */
export type StateWords = "housing" | "site" | "road" | "network";
export const wordsOf = (kind: DamageKind): StateWords => (kind === "housing" || kind === "road" || kind === "network" ? kind : "site");
/** « Pont routier, Oued Rheraya : route coupée », pour un lecteur d'écran et la recherche. */
export const damageTitle = (d: Pick<DamageAssessment, "kind" | "habitability" | "building" | "zone">, c: { states: Record<StateWords, Record<Habitability, string>> }): string =>
  `${d.building}, ${d.zone} : ${c.states[wordsOf(d.kind)][d.habitability].toLocaleLowerCase()}`;
/** On ne loge personne sur un pont ni dans un transformateur. */
export const lodges = (kind: DamageKind): boolean => kind !== "road" && kind !== "network";

export const GRADES: readonly DamageGrade[] = [1, 2, 3, 4, 5];
/** Du plus grave au moins grave : l'ordre dans lequel un commandement lit. */
export const HAB_ORDER: readonly Habitability[] = ["no", "restricted", "ok"];

/** Les fiches d'une opération ; sans elle, toutes. */
export const ofOperation = (list: readonly DamageAssessment[], incidentId: string | null): DamageAssessment[] => list.filter((d) => !incidentId || d.incidentId === incidentId);

/** Les chiffres d'en-tête. */
export interface DamageSummary {
  total: number;
  /** Inhabitables, coupés ou hors service. */
  out: number;
  restricted: number;
  cutRoads: number;
}

export function summarise(list: readonly DamageAssessment[]): DamageSummary {
  const out = list.filter((d) => d.habitability === "no");
  return { total: list.length, out: out.length, restricted: list.filter((d) => d.habitability === "restricted").length, cutRoads: out.filter((d) => d.kind === "road").length };
}

/**
 * Les fiches qui répondent au filtre d'habitabilité et à la recherche (sur la
 * référence, la nature, le bâtiment, le lieu, l'évaluateur et la note).
 */
export function filterAssessments(
  list: readonly DamageAssessment[],
  habitability: Habitability | "all",
  query: string,
  /** Comment l'écran nomme la nature d'une fiche : on cherche « route » comme « pont ». */
  kindName: (kind: DamageKind) => string = (kind) => kind,
): DamageAssessment[] {
  const q = query.trim().toLowerCase();
  return list.filter(
    (d) =>
      (habitability === "all" || d.habitability === habitability) &&
      (!q || `${d.id} ${kindName(d.kind)} ${d.building} ${d.zone} ${d.assessorName} ${d.note}`.toLowerCase().includes(q)),
  );
}

/** Gravité d'une évaluation : le grade d'abord, l'habitabilité ensuite. */
function severity(e: { grade: number; habitability: Habitability }): number {
  return e.grade * 10 + (2 - HAB_ORDER.indexOf(e.habitability));
}

/** Sens de la dernière réévaluation : aggravée, améliorée, ou constat inchangé. */
export function trendOf(d: DamageAssessment): "worse" | "better" | "same" | null {
  const prev = d.history.at(-1);
  if (!prev) return null;
  const now = severity(d);
  const before = severity(prev);
  if (now > before) return "worse";
  if (now < before) return "better";
  return "same";
}

// ---------------------------------------------------------------------------
// Ceux qu'il faut reloger
// ---------------------------------------------------------------------------

/** Ce qu'une annonce a pris en charge : ceux qu'on attend ou qui sont là ; close, seulement ceux qui sont venus. */
const sent = (a: ArrivalView): number => (a.closed ? a.received : Math.max(a.people, a.received));

/** Les annonces parties de ce bâtiment, la plus récente d'abord. */
export const arrivalsFrom = (arrivals: readonly ArrivalView[], damageId: string): ArrivalView[] => arrivals.filter((a) => a.damageId === damageId);

/**
 * Combien de personnes de ce bâtiment n'ont encore aucun abri. Un nouveau
 * constat recompte ceux qui sont dehors : ce qu'on avait annoncé avant lui
 * n'en est plus déduit.
 */
export function toRehouse(d: Pick<DamageAssessment, "id" | "displaced" | "at">, arrivals: readonly ArrivalView[]): number {
  const settled = arrivalsFrom(arrivals, d.id).filter((a) => a.at >= d.at);
  return Math.max(0, d.displaced - settled.reduce((n, a) => n + sent(a), 0));
}

export interface ShelterPlaces<S> {
  shelter: S;
  free: number;
  /** À vol d'oiseau, depuis le bâtiment. */
  km: number | null;
  serves: boolean;
}

/**
 * Où envoyer des familles : les abris de l'opération d'abord, puis les plus
 * proches. Les places de ceux qu'on attend sont déjà prises.
 */
export function sheltersFor<S extends { id: string; capacity: number; occupants: number; ll?: readonly number[] | null; incidentId?: string }>(
  shelters: readonly S[],
  arrivals: readonly ArrivalView[],
  incidentId: string,
  from: LngLat | undefined,
): ShelterPlaces<S>[] {
  return shelters
    .map((shelter) => ({
      shelter,
      free: Math.max(0, shelter.capacity - shelter.occupants - arrivals.reduce((n, a) => n + (a.shelterId === shelter.id ? a.awaited : 0), 0)),
      km: from && shelter.ll ? haversineKm(from, [shelter.ll[0], shelter.ll[1]]) : null,
      serves: shelter.incidentId === incidentId,
    }))
    .filter((x) => x.free > 0)
    .sort((a, b) => Number(b.serves) - Number(a.serves) || (a.km ?? 1e9) - (b.km ?? 1e9) || b.free - a.free);
}

/** Les places libres des abris qui servent ces opérations, et combien ils sont. */
export function placesServing<S extends Parameters<typeof sheltersFor>[0][number]>(shelters: readonly S[], arrivals: readonly ArrivalView[], incidentIds: readonly string[]): { free: number; shelters: number } {
  const mine = shelters.filter((s) => s.incidentId && incidentIds.includes(s.incidentId));
  return { shelters: mine.length, free: sheltersFor(mine, arrivals, "", undefined).reduce((n, x) => n + x.free, 0) };
}

// ---------------------------------------------------------------------------
// Ce que le relevé appelle
// ---------------------------------------------------------------------------

/** À partir du grade 4, des parties du bâtiment tombent : on n'approche plus. */
const COLLAPSE_GRADE = 4;
/** Un barrage à moins de deux kilomètres de la coupure l'annonce encore. */
const BLOCK_NEAR_KM = 2;
/** Un accès restreint se revoit dans la journée : les répliques et la pluie changent un constat. */
export const RECHECK_MS = 24 * 3_600_000;

export type FollowUpKind = "rehouse" | "block" | "cordon" | "repair" | "confirm" | "attach" | "recheck";
export interface FollowUp {
  kind: FollowUpKind;
  damage: DamageAssessment;
  /** Personnes sans abri, pour `rehouse`. */
  people?: number;
}

const ORDER: Record<FollowUpKind, number> = { rehouse: 0, block: 1, cordon: 2, repair: 3, confirm: 4, attach: 5, recheck: 6 };

/**
 * Où en est la remise en état : rien n'est commandé, quelqu'un y travaille, ou
 * le travail est contrôlé et personne n'est encore repassé. Un constat fait
 * après le contrôle dit ce qu'il en reste : s'il est encore mauvais, un autre
 * travail est à donner.
 */
export function workOn(d: Pick<DamageAssessment, "habitability" | "repair" | "at">): "none" | "running" | "over" {
  if (!d.repair) return "none";
  if (d.repair.status !== "verified") return "running";
  return d.habitability !== "ok" && d.repair.at > d.at ? "over" : "none";
}

export const pointOf = (d: Pick<DamageAssessment, "ll">): LngLat | undefined => (d.ll ? [d.ll[0], d.ll[1]] : undefined);

/**
 * Le point est-il tenu : dans un périmètre, ou coupé par un barrage proche ?
 * Un tracé seulement prévu ne tient rien.
 */
function held(d: DamageAssessment, tracings: readonly TracingView[]): boolean {
  const at = pointOf(d);
  if (!at) return true;
  return tracings.some((t) => {
    if (t.state !== "active") return false;
    if (within(t, at)) return true;
    return d.kind === "road" && t.kind === "roadblock" && haversineKm(at, [t.points[0][0], t.points[0][1]]) <= BLOCK_NEAR_KM;
  });
}

/**
 * Ce qu'il reste à faire de chaque constat, le plus pressant d'abord. `live` :
 * l'opération est en cours ; close, elle n'appelle plus rien. `tracings` est
 * `null` quand ce compte ne lit pas les tracés : on ne réclame pas un périmètre
 * qu'il ne verrait pas.
 */
export function followUps(
  list: readonly DamageAssessment[],
  ctx: { live: (incidentId: string) => boolean; arrivals: readonly ArrivalView[]; tracings: readonly TracingView[] | null; now: number },
): FollowUp[] {
  const out: FollowUp[] = [];
  for (const damage of list) {
    if (!damage.incidentId || !damage.ll) {
      out.push({ kind: "attach", damage });
      continue;
    }
    if (!ctx.live(damage.incidentId)) continue;
    const people = toRehouse(damage, ctx.arrivals);
    if (people > 0) out.push({ kind: "rehouse", damage, people });
    const work = workOn(damage);
    const mine = ctx.tracings?.filter((t) => t.incidentId === damage.incidentId);
    if (mine && !held(damage, mine)) {
      if (damage.kind === "road") {
        // Le travail contrôlé, on va voir si l'on passe avant de barrer.
        if (damage.habitability === "no" && work !== "over") out.push({ kind: "block", damage });
      } else if (damage.grade >= COLLAPSE_GRADE) out.push({ kind: "cordon", damage });
    }
    if (work === "over") out.push({ kind: "confirm", damage });
    else if (damage.habitability === "no" && !lodges(damage.kind) && work === "none") out.push({ kind: "repair", damage });
    else if (damage.habitability === "restricted" && ctx.now - Date.parse(damage.at) > RECHECK_MS) out.push({ kind: "recheck", damage });
  }
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || (b.people ?? 0) - (a.people ?? 0) || b.damage.grade - a.damage.grade || a.damage.at.localeCompare(b.damage.at));
}
