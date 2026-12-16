// ============================================================================
// IRIS — écran Personnel : lectures pures de la recherche du personnel (ADR 0032)
//
// La recherche (`/directory/people`) sert toutes les personnes inscrites dans
// les unités, établissements de santé, abris et sites mortuaires que le compte
// peut lire, avec les engagements ouverts. Ce fichier en tire ce que l'écran
// montre : les chiffres de tête, les compteurs de chaque filtre, les entités
// qui tiennent du personnel, les engagements à relever. Les règles qui
// comptent (qui peut partir, qui peut être libéré) restent celles du serveur.
// ============================================================================

import { HOLDER_KINDS, type HolderKind, type PersonCategory } from "@/lib/roster";
import {
  filterPeople,
  isFree,
  scarceSkills,
  type EngagementView,
  type PeopleFilter,
  type PersonCard,
  type Suggestion,
} from "@/lib/registres";

/** Les choix du filtre de disponibilité, dans l'ordre de l'écran. */
export const PEOPLE_STATUS_FILTERS = ["all", "free", "engaged", "deployed", "rest", "unavailable"] as const;
export type PeopleStatusFilter = (typeof PEOPLE_STATUS_FILTERS)[number];

/** Les familles de suggestions, dans l'ordre où la liste les regroupe. */
export const SUGGESTION_ORDER: readonly Suggestion["kind"][] = ["spec", "skill", "fonction", "name", "holder"];

/** Une ligne d'engagement ouvert est-elle celle d'une personne ? */
export const personEngagements = (open: readonly EngagementView[]) => open.filter((e) => e.kind === "person");

/** Les chiffres de tête : inscrits, libres, engagés, relèves dues, compétences rares. */
export function peopleKpis(people: readonly PersonCard[], open: readonly EngagementView[]) {
  const persons = personEngagements(open);
  return {
    total: people.length,
    free: people.filter(isFree).length,
    engaged: people.filter((p) => !!p.engagement).length,
    relief: persons.filter((e) => e.relief).length,
    /** Engagements ouverts sur un incident déjà clos : à libérer. */
    stale: persons.filter((e) => !e.incidentOpen).length,
    /** Compétences qu'aucune personne libre ne tient plus (la station en compte au moins un titulaire). */
    exhausted: scarceSkills(people, 1, 1000).length,
  };
}

/** Une entité qui tient au moins une personne : de quoi remplir le filtre « Entité ». */
export interface HolderOption {
  /** `kind:id`, la clé du filtre. */
  key: string;
  kind: HolderKind;
  id: string;
  name: string;
  city: string;
  n: number;
}

/** Les entités qui tiennent du personnel, par nature (ordre des écrans) puis par nom ; `kind` pour n'en garder qu'une nature. */
export function holdersWithPeople(people: readonly PersonCard[], kind: HolderKind | "all" = "all"): HolderOption[] {
  const map = new Map<string, HolderOption>();
  for (const p of people) {
    if (kind !== "all" && p.holderKind !== kind) continue;
    const key = `${p.holderKind}:${p.holderId}`;
    const cur = map.get(key);
    if (cur) cur.n += 1;
    else map.set(key, { key, kind: p.holderKind, id: p.holderId, name: p.holderName, city: p.holderCity, n: 1 });
  }
  return [...map.values()].sort(
    (a, b) => HOLDER_KINDS.indexOf(a.kind) - HOLDER_KINDS.indexOf(b.kind) || a.name.localeCompare(b.name, "fr"),
  );
}

/**
 * Compteurs « à facettes » : pour chaque choix d'un filtre, combien de
 * personnes resteraient si on le prenait, les AUTRES filtres en place. Le
 * chiffre affiché sur un bouton dit donc ce qu'on obtiendra en cliquant.
 */
export function statusCounts(people: readonly PersonCard[], f: PeopleFilter): Record<PeopleStatusFilter, number> {
  const base = filterPeople(people, { ...f, status: "all" });
  const out = {} as Record<PeopleStatusFilter, number>;
  for (const s of PEOPLE_STATUS_FILTERS) out[s] = s === "all" ? base.length : filterPeople(base, { ...f, q: "", status: s }).length;
  return out;
}

export function categoryCounts(people: readonly PersonCard[], f: PeopleFilter, order: readonly PersonCategory[]): Record<PersonCategory, number> {
  const base = filterPeople(people, { ...f, category: "all" });
  const out = Object.fromEntries(order.map((c) => [c, 0])) as Record<PersonCategory, number>;
  for (const p of base) out[p.category] = (out[p.category] ?? 0) + 1;
  return out;
}

export function holderKindCounts(people: readonly PersonCard[], f: PeopleFilter): Record<HolderKind, number> {
  const base = filterPeople(people, { ...f, holderKind: "all", holder: "all" });
  const out = Object.fromEntries(HOLDER_KINDS.map((k) => [k, 0])) as Record<HolderKind, number>;
  for (const p of base) out[p.holderKind] += 1;
  return out;
}

/** Un filtre est-il posé (autre que la saisie) ? Sert le bouton « Réinitialiser ». */
export const hasFacet = (f: PeopleFilter) => f.category !== "all" || f.holderKind !== "all" || f.holder !== "all" || f.status !== "all";

/**
 * Ce que devient la recherche quand on choisit une suggestion : une entité
 * pose le filtre « Entité » (et vide la saisie) ; le reste remplace la saisie
 * par la valeur choisie.
 */
export function applySuggestion(f: PeopleFilter, s: Suggestion, people: readonly PersonCard[]): PeopleFilter {
  if (s.kind === "holder") {
    const p = people.find((x) => x.holderName === s.value);
    if (p) return { ...f, q: "", holderKind: p.holderKind, holder: `${p.holderKind}:${p.holderId}` };
  }
  return { ...f, q: s.value };
}

/** Les suggestions rangées par famille, dans l'ordre de `SUGGESTION_ORDER`, l'ordre de fréquence gardé dans chaque famille. */
export function groupSuggestions(list: readonly Suggestion[]): { kind: Suggestion["kind"]; items: Suggestion[] }[] {
  return SUGGESTION_ORDER.map((kind) => ({ kind, items: list.filter((s) => s.kind === kind) })).filter((g) => g.items.length > 0);
}

/** L'effectif par nature d'entité : libres, engagés, autres. */
export function staffByHolderKind(people: readonly PersonCard[]) {
  return HOLDER_KINDS.map((kind) => {
    const rows = people.filter((p) => p.holderKind === kind);
    const free = rows.filter(isFree).length;
    const engaged = rows.filter((p) => !!p.engagement).length;
    return { kind, total: rows.length, free, engaged, other: rows.length - free - engaged };
  }).filter((r) => r.total > 0);
}

/** Les engagements de personnes ouverts, les plus anciens d'abord (la relève d'abord). */
export function openPersonEngagements(open: readonly EngagementView[], incidentId: string | "all" = "all"): EngagementView[] {
  return personEngagements(open)
    .filter((e) => incidentId === "all" || e.incidentId === incidentId)
    .sort((a, b) => b.hours - a.hours || a.assignedAt.localeCompare(b.assignedAt) || a.label.localeCompare(b.label, "fr"));
}

/** Les incidents des engagements de personnes ouverts, avec leur compte, le plus chargé d'abord. */
export function engagementIncidents(open: readonly EngagementView[]): { id: string; label: string; n: number; relief: number }[] {
  const map = new Map<string, { id: string; label: string; n: number; relief: number }>();
  for (const e of personEngagements(open)) {
    const cur = map.get(e.incidentId) ?? { id: e.incidentId, label: e.incidentLabel, n: 0, relief: 0 };
    cur.n += 1;
    if (e.relief) cur.relief += 1;
    map.set(e.incidentId, cur);
  }
  return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "fr"));
}

/** Avancement vers la relève, de 0 à 1 (au-delà : 1). */
export const reliefProgress = (hours: number, reliefHours: number) => (reliefHours > 0 ? Math.min(1, Math.max(0, hours / reliefHours)) : 0);

/** Le nom affiché d'une personne : grade et nom. */
export const personName = (p: { grade: string; nom: string }) => [p.grade, p.nom].filter(Boolean).join(" ");

/** Un numéro composable : les seuls chiffres et le « + » de tête (pour `tel:`). */
export const telHref = (phone: string) => `tel:${phone.trim().replace(/(?!^\+)[^\d]/g, "")}`;
