// ============================================================================
// IRIS — le registre des exercices (réponse 83, ADR 0060) : types et lecture
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { FlashAlert, Notice } from "@/lib/types";

type Schemas = components["schemas"];
export type ExerciseView = Schemas["ExerciseView"];
export type ExercisesBoardView = Schemas["ExercisesBoardView"];
export type ExerciseStart = ExerciseView["start"];
/** Le scénario du registre qu'un exercice joue (ADR 0108). */
export type ExerciseScenario = NonNullable<ExerciseView["scenario"]>;

export const EXERCISE_STARTS = ["means", "sample"] as const satisfies readonly ExerciseStart[];
export const EXERCISE_LIMITS = { name: 80, goal: 400, lesson: 2000 } as const;

/** Combien de temps il a tourné, en minutes ; jusqu'à `now` s'il tourne encore. */
export function exerciseMinutes(x: Pick<ExerciseView, "openedAt" | "closedAt">, now: number): number {
  const end = x.closedAt ? new Date(x.closedAt).getTime() : now;
  return Math.max(0, Math.round((end - new Date(x.openedAt).getTime()) / 60_000));
}

/** Ce qu'une fenêtre d'ouverture propose comme nom quand on choisit un scénario : le sien, tant qu'on n'en a pas écrit un autre. */
export function nameAfterPick(current: string, before: string | null, next: string | null): string {
  const typed = current.trim();
  if (typed !== "" && typed !== (before ?? "").trim()) return current;
  return (next ?? "").slice(0, EXERCISE_LIMITS.name);
}

/** Ce qui attend au réel pendant qu'on s'exerce. */
export interface RealWaiting {
  alerts: number;
  flash: number;
}

/** Les alertes arrivées depuis qu'on est entré, et les messages Flash encore à accuser. Ouvrir ou fermer un exercice n'appelle personne. */
export function realWaiting(notices: readonly Notice[], flashes: readonly FlashAlert[], since: string): RealWaiting {
  const from = new Date(since).getTime();
  return { alerts: notices.filter((n) => n.kind !== "exercise" && new Date(n.at).getTime() >= from).length, flash: flashes.length };
}
