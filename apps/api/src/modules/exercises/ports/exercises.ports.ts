// ============================================================================
// IRIS — ports des exercices : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { Exercise, ExercisesState, ExerciseStart } from "@/modules/exercises/domain/exercise";

export interface ExercisesStore {
  load(): ExercisesState;
  save(state: ExercisesState): void;
}
export const EXERCISES_STORE = Symbol("EXERCISES_STORE");

/** Le registre des comptes tel qu'un exercice le reçoit : sans mot de passe ni code. */
export type AccountRegistry = Record<string, unknown>;

/** Ce qu'un exercice trouve en s'ouvrant : un état par module, sous son nom. */
export type StartingState = Record<string, unknown>;

export interface ExerciseAccounts {
  registry(): AccountRegistry;
  nameOf(username: string): string;
  /** Les comptes en service. */
  everyone(): string[];
  /** Le compte existe encore dans la station, et n'est pas suspendu. */
  isActive(username: string): boolean;
}
export const EXERCISE_ACCOUNTS = Symbol("EXERCISE_ACCOUNTS");

export interface ExerciseMeans {
  /** L'état de départ, comptes compris. */
  starting(start: ExerciseStart): StartingState;
}
export const EXERCISE_MEANS = Symbol("EXERCISE_MEANS");

/** L'exercice ne s'est pas ouvert, ou s'est arrêté. */
export class ExerciseWorldError extends Error {}

/**
 * Le monde de l'exercice : une API à part, avec son propre état. Un seul à la
 * fois.
 */
export interface ExerciseWorld {
  /** Pose l'état de départ d'un exercice neuf. */
  prepare(id: string, starting: StartingState): void;
  /** Le met en marche s'il ne l'est pas ; se résout quand il répond. */
  run(id: string, start: ExerciseStart): Promise<void>;
  /** L'arrête ; ce qui s'y est passé est enregistré. */
  stop(): Promise<void>;
  /** Efface ce qu'un exercice arrêté a enregistré. */
  erase(id: string): void;
  /** Y met à jour les comptes de la station. */
  admit(accounts: AccountRegistry): void;
  /** Le jeton d'un compte, valable dans cet exercice et nulle part ailleurs. `entity` : celle des deux qu'il tient en ce moment. */
  pass(username: string, role: string, entity?: string): Promise<string>;
}
export const EXERCISE_WORLD = Symbol("EXERCISE_WORLD");

export interface ExerciseEvents {
  opened(exercise: Exercise, to: readonly string[]): void;
  closed(exercise: Exercise, by: { username: string; name: string }): void;
  changed(): void;
}
export const EXERCISE_EVENTS = Symbol("EXERCISE_EVENTS");

export interface ExerciseClock {
  now(): Date;
}
export const EXERCISE_CLOCK = Symbol("EXERCISE_CLOCK");
