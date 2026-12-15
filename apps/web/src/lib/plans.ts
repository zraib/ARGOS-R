// ============================================================================
// IRIS — registre des plans : types du contrat et lectures pures de l'écran
//
// Les plans viennent de `/plans` (ADR 0020) ; ce fichier ne fait que les
// compter, les filtrer et dire quels gestes un plan permet, sans état. Les
// règles qui comptent sont celles du serveur : l'écran ne propose que ce que
// le serveur acceptera.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];
/** Le registre tel que `/plans` le sert. */
export type PlansRegisterView = Schemas["PlansRegisterView"];
export type Plan = Schemas["PlanView"];
export type PlanEvent = Schemas["PlanEvent"];
export type PlanStatus = Schemas["PlanStatus"];
export type PlanField = Schemas["PlanField"];

/** L'ordre dans lequel l'écran présente les états (le filtre, les compteurs). */
export const STATUS_ORDER: readonly PlanStatus[] = ["active", "review", "draft", "expired"];

/** États qu'un plan peut prendre à son inscription (jamais expiré). */
export type InitialStatus = Exclude<PlanStatus, "expired">;
export const INITIAL_STATUSES: readonly InitialStatus[] = ["draft", "review", "active"];

/**
 * Passages permis, dans l'ordre où l'écran propose les boutons : le geste
 * attendu d'abord. Même table que le serveur (`TRANSITIONS`).
 */
export const NEXT_STATUSES: Readonly<Record<PlanStatus, readonly PlanStatus[]>> = {
  draft: ["review"],
  review: ["active", "draft"],
  active: ["review", "expired"],
  expired: ["draft"],
};

/** Bornes du serveur (`PLAN_LIMITS`). */
export const PLAN_LIMITS = { name: 160, type: 60, zone: 120, version: 20, note: 1000 } as const;

/** Les chiffres d'en-tête. */
export interface PlansSummary {
  total: number;
  active: number;
  triggered: number;
  review: number;
  draft: number;
  expired: number;
}

export function summarise(list: readonly Plan[]): PlansSummary {
  const n = (s: PlanStatus) => list.filter((p) => p.status === s).length;
  return {
    total: list.length,
    active: n("active"),
    triggered: list.filter((p) => p.triggered !== null).length,
    review: n("review"),
    draft: n("draft"),
    expired: n("expired"),
  };
}

/** Texte sans accents ni casse, pour la recherche. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Les plans de l'état choisi qui contiennent la recherche (référence, nom, type, zone). */
export function filterPlans(list: readonly Plan[], status: "all" | PlanStatus, query: string): Plan[] {
  const q = plain(query.trim());
  return list.filter(
    (p) => (status === "all" || p.status === status) && (!q || plain(`${p.id} ${p.name} ${p.type} ${p.zone}`).includes(q)),
  );
}

/** Le contenu d'un plan se modifie en brouillon et en révision ; une version en vigueur est figée. */
export function contentEditable(plan: Pick<Plan, "status">): boolean {
  return plan.status === "draft" || plan.status === "review";
}

/** Les passages que l'écran propose : aucun tant que le plan est déclenché (il se lève d'abord). */
export function nextStatuses(plan: Pick<Plan, "status" | "triggered">): readonly PlanStatus[] {
  return plan.triggered ? [] : NEXT_STATUSES[plan.status];
}

/** Le dernier geste (l'historique garde toujours la création). */
export function lastEvent(plan: Pick<Plan, "history">): PlanEvent | null {
  return plan.history.length > 0 ? plan.history[plan.history.length - 1] : null;
}

/** Valeurs distinctes, dans l'ordre alphabétique de la langue (types, zones déjà saisis). */
export function distinct(values: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values) {
    const t = v.trim();
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Ce qu'on saisit pour un plan, tel que le formulaire le tient. */
export interface PlanDraft {
  name: string;
  type: string;
  zone: string;
  version: string;
  note: string;
}

export const EMPTY_DRAFT: PlanDraft = { name: "", type: "", zone: "", version: "", note: "" };

export function draftOf(plan: Pick<Plan, "name" | "type" | "zone" | "version" | "note">): PlanDraft {
  return { name: plan.name, type: plan.type, zone: plan.zone, version: plan.version, note: plan.note };
}

/** Les champs requis sont remplis et tiennent dans leurs bornes. */
export function draftReady(d: PlanDraft): boolean {
  const fields = ["name", "type", "zone", "version"] as const;
  return (
    fields.every((f) => d[f].trim().length > 0 && d[f].trim().length <= PLAN_LIMITS[f]) &&
    d.note.trim().length <= PLAN_LIMITS.note
  );
}

/** Le formulaire diffère-t-il du plan (espaces de bord ignorés, comme le serveur) ? */
export function draftChanged(d: PlanDraft, plan: Pick<Plan, "name" | "type" | "zone" | "version" | "note">): boolean {
  const squash = (s: string) => s.replace(/\s+/g, " ").trim();
  const note = (s: string) => s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return (
    squash(d.name) !== plan.name ||
    squash(d.type) !== plan.type ||
    squash(d.zone) !== plan.zone ||
    squash(d.version) !== plan.version ||
    note(d.note) !== plan.note
  );
}

/** Le corps envoyé au serveur, bords nettoyés (le serveur nettoie aussi l'intérieur). */
export function bodyOf(d: PlanDraft): { name: string; type: string; zone: string; version: string; note: string } {
  return { name: d.name.trim(), type: d.type.trim(), zone: d.zone.trim(), version: d.version.trim(), note: d.note.trim() };
}
