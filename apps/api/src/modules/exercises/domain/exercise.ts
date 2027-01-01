// ============================================================================
// IRIS — les exercices (réponse 83, ADR 0060)
//
// « Les mêmes écrans avec un bandeau "Exercice", et rien ne se mélange au
// réel. » Un exercice est donc un monde à part : ses incidents, ses ordres, ses
// messages et ses alertes vivent ailleurs que ceux de la station. Ici, on ne
// tient que son registre : qui l'a ouvert, sur quel départ, qui l'a rejoint, ce
// qu'on en retient.
//
// Un seul est ouvert à la fois : on ne se demande jamais dans lequel on est.
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

/** `means` : les moyens réels de la station, sans aucun incident ; `sample` : la situation de démonstration. */
export const EXERCISE_STARTS = ["means", "sample"] as const;
export type ExerciseStart = (typeof EXERCISE_STARTS)[number];

export const EXERCISE_LIMITS = { name: 80, goal: 400, lesson: 2000 } as const;

export interface ExerciseParticipant {
  username: string;
  name: string;
  role: string;
  /** Première entrée (ISO 8601). */
  at: string;
}

/**
 * Le scénario qu'un exercice joue (ADR 0108) : sa référence au registre des
 * scénarios, et ce qu'il s'appelait le jour de l'ouverture. La fiche, elle,
 * reste au registre : l'exercice ne la consomme pas.
 */
export interface ExerciseScenario {
  id: string;
  name: string;
  hazard: string;
}

export interface Exercise {
  id: string;
  name: string;
  /** Ce qu'on veut éprouver. */
  goal: string;
  start: ExerciseStart;
  /** Le scénario joué, s'il y en a un. */
  scenario: ExerciseScenario | null;
  status: "open" | "closed";
  openedAt: string;
  openedBy: string;
  openedByName: string;
  closedAt: string | null;
  closedByName: string | null;
  /** Ce qu'on en retient, écrit à la fermeture. */
  lesson: string;
  participants: ExerciseParticipant[];
}

export interface ExercisesState {
  items: Exercise[];
  seq: number;
}

export interface ExerciseActor {
  username: string;
  name: string;
  role: string;
}

export class ExerciseValidationError extends Error {}
export class ExerciseConflictError extends Error {}
export class ExerciseNotFoundError extends Error {}

const clean = (text: string | undefined): string => (text ?? "").trim().replace(/[ \t]+/g, " ");

function bounded(text: string | undefined, max: number, label: string): string {
  const out = clean(text);
  if (out.length > max) throw new ExerciseValidationError(`${label} : ${max} caractères au plus.`);
  return out;
}

export const emptyExercisesState = (): ExercisesState => ({ items: [], seq: 0 });

/** Ce qu'un exercice retient du scénario qu'il joue ; `null` si la référence ne se lit pas. */
function playedOf(raw: unknown): ExerciseScenario | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { id, name, hazard } = raw as Partial<Record<keyof ExerciseScenario, unknown>>;
  if (typeof id !== "string" || !/^SIM-\d+$/.test(id) || typeof name !== "string") return null;
  return { id, name: clean(name).slice(0, EXERCISE_LIMITS.name), hazard: typeof hazard === "string" ? hazard.slice(0, 40) : "" };
}

/** L'exercice en cours, s'il y en a un. */
export const currentExercise = (state: ExercisesState): Exercise | undefined => state.items.find((x) => x.status === "open");

function found(state: ExercisesState, id: string): Exercise {
  const x = state.items.find((e) => e.id === id);
  if (!x) throw new ExerciseNotFoundError(`Exercice inconnu : ${id}`);
  return x;
}

const replace = (state: ExercisesState, next: Exercise): ExercisesState => ({ ...state, items: state.items.map((x) => (x.id === next.id ? next : x)) });

function alone(state: ExercisesState): void {
  const open = currentExercise(state);
  if (open) throw new ExerciseConflictError(`L'exercice « ${open.name} » est déjà ouvert : fermez-le d'abord.`);
}

export function openExercise(
  state: ExercisesState,
  input: { name: string; goal?: string; start: ExerciseStart; scenario?: ExerciseScenario | null },
  by: ExerciseActor,
  at: string,
): { state: ExercisesState; exercise: Exercise } {
  const name = bounded(input.name, EXERCISE_LIMITS.name, "Le nom");
  if (!name) throw new ExerciseValidationError("Un exercice a un nom.");
  alone(state);
  const seq = state.seq + 1;
  const exercise: Exercise = {
    id: `EX-${seq}`,
    name,
    goal: bounded(input.goal, EXERCISE_LIMITS.goal, "L'objectif"),
    start: input.start,
    scenario: input.scenario ? playedOf(input.scenario) : null,
    status: "open",
    openedAt: at,
    openedBy: by.username,
    openedByName: by.name,
    closedAt: null,
    closedByName: null,
    lesson: "",
    participants: [],
  };
  return { state: { seq, items: [exercise, ...state.items] }, exercise };
}

/** Ferme l'exercice : plus personne n'y entre, ce qui s'y est passé reste. */
export function closeExercise(state: ExercisesState, id: string, lesson: string | undefined, by: ExerciseActor, at: string): { state: ExercisesState; exercise: Exercise } {
  const x = found(state, id);
  if (x.status === "closed") throw new ExerciseConflictError("Cet exercice est déjà fermé.");
  const exercise: Exercise = { ...x, status: "closed", closedAt: at, closedByName: by.name, lesson: bounded(lesson, EXERCISE_LIMITS.lesson, "Le bilan") };
  return { state: replace(state, exercise), exercise };
}

/** Rouvre un exercice là où il s'était arrêté. */
export function reopenExercise(state: ExercisesState, id: string): { state: ExercisesState; exercise: Exercise } {
  const x = found(state, id);
  if (x.status === "open") throw new ExerciseConflictError("Cet exercice est déjà ouvert.");
  alone(state);
  const exercise: Exercise = { ...x, status: "open", closedAt: null, closedByName: null };
  return { state: replace(state, exercise), exercise };
}

/** Efface un exercice fermé, avec tout ce qui s'y est passé. */
export function eraseExercise(state: ExercisesState, id: string): ExercisesState {
  if (found(state, id).status === "open") throw new ExerciseConflictError("Fermez l'exercice avant de l'effacer.");
  return { ...state, items: state.items.filter((x) => x.id !== id) };
}

/** Un compte entre dans l'exercice. Il n'est compté qu'une fois. */
export function joinExercise(state: ExercisesState, id: string, who: ExerciseActor, at: string): { state: ExercisesState; exercise: Exercise } {
  const x = found(state, id);
  if (x.status === "closed") throw new ExerciseConflictError("Cet exercice est fermé.");
  if (x.participants.some((p) => p.username === who.username)) return { state, exercise: x };
  const exercise: Exercise = { ...x, participants: [...x.participants, { ...who, at }] };
  return { state: replace(state, exercise), exercise };
}

/** Relit l'état enregistré ; une ligne illisible est écartée, pas le registre. */
export function restoreExercisesState(raw: unknown): ExercisesState {
  if (typeof raw !== "object" || raw === null) return emptyExercisesState();
  const { items, seq } = raw as { items?: unknown; seq?: unknown };
  const kept = (Array.isArray(items) ? items : []).filter(
    (x): x is Exercise => typeof x === "object" && x !== null && /^EX-\d+$/.test(String((x as Exercise).id)) && typeof (x as Exercise).name === "string",
  );
  const rows = kept.map((x): Exercise => ({
    ...x,
    goal: x.goal ?? "",
    lesson: x.lesson ?? "",
    start: EXERCISE_STARTS.includes(x.start) ? x.start : "means",
    scenario: playedOf(x.scenario),
    status: x.status === "open" ? "open" : "closed",
    closedAt: x.closedAt ?? null,
    closedByName: x.closedByName ?? null,
    participants: Array.isArray(x.participants) ? x.participants : [],
  }));
  const highest = Math.max(0, ...rows.map((x) => Number(x.id.slice(3))));
  return { items: rows, seq: Math.max(highest, typeof seq === "number" && Number.isFinite(seq) ? seq : 0) };
}
