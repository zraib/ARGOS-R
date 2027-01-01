// ============================================================================
// IRIS — ce qu'un scénario a fait écrire ou jouer (ADR 0100, ADR 0108)
//
// Un lien porte la nature (plan, exercice), la référence et l'intitulé du jour
// où il a été posé. Ici, on le rapproche des registres : ce qu'on peut relier
// se choisit dans le registre, et un lien mène à la fiche tant que le registre
// la tient. Un plan tenu hors de la station se relie encore à la main.
// ============================================================================

import type { ExerciseView } from "@/lib/exercises";
import { exerciseHref, planHref } from "@/lib/nav";
import type { Plan } from "@/lib/plans";
import type { ScenarioLink } from "@/lib/scenarios";

/** Ce que le compte lit des deux registres ; `null` : il ne lit pas celui-là. */
export interface LinkRegisters {
  plans: readonly Pick<Plan, "id" | "name" | "status">[] | null;
  exercises: readonly ExerciseView[] | null;
}

export interface LinkChoice {
  id: string;
  label: string;
}

/** Bornes du serveur pour un lien. */
export const LINK_LIMITS = { id: 40, label: 80 } as const;

/** Ce que le registre de cette nature propose : tout ce qui n'est pas déjà relié, le plus récent d'abord. Un plan échu ne se relie plus. */
export function linkChoices(kind: ScenarioLink["kind"], registers: LinkRegisters, linked: readonly ScenarioLink[]): LinkChoice[] {
  const taken = new Set(linked.filter((l) => l.kind === kind).map((l) => l.id));
  const rows: LinkChoice[] =
    kind === "plan"
      ? (registers.plans ?? []).filter((p) => p.status !== "expired").map((p) => ({ id: p.id, label: p.name }))
      : (registers.exercises ?? []).map((e) => ({ id: e.id, label: e.name }));
  return rows.filter((r) => !taken.has(r.id)).map((r) => ({ id: r.id, label: r.label.slice(0, LINK_LIMITS.label) }));
}

/** Où mène un lien, et l'exercice qu'il désigne : rien si le registre ne tient plus cette fiche, ou si le compte ne le lit pas. */
export function linkTarget(link: ScenarioLink, registers: LinkRegisters): { href: string; exercise: ExerciseView | null } | null {
  if (link.kind === "plan") return registers.plans?.some((p) => p.id === link.id) ? { href: planHref(link.id), exercise: null } : null;
  const exercise = registers.exercises?.find((e) => e.id === link.id) ?? null;
  return exercise ? { href: exerciseHref(exercise.id), exercise } : null;
}

/** Un exercice peut-il s'ouvrir sur ce scénario, ici et maintenant ? Il faut pouvoir en ouvrir, qu'aucun ne tourne, et que la fiche ne soit pas archivée. */
export function mayPlay(board: { canRun: boolean; open: unknown } | null, status: string): boolean {
  return board !== null && board.canRun && board.open === null && status !== "archived";
}
