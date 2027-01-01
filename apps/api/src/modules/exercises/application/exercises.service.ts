// ============================================================================
// IRIS — cas d'usage des exercices (réponse 83, ADR 0060)
//
// Ouvrir, entrer, fermer, rouvrir, effacer. Entrer rend un jeton qui ne vaut
// que dans l'exercice : celui du réel n'y ouvre rien, et l'inverse non plus.
// ============================================================================

import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import {
  closeExercise,
  currentExercise,
  eraseExercise,
  ExerciseConflictError,
  joinExercise,
  openExercise,
  reopenExercise,
  ExerciseValidationError,
  type Exercise,
  type ExerciseActor,
  type ExerciseParticipant,
  type ExerciseScenario,
  type ExercisesState,
  type ExerciseStart,
} from "@/modules/exercises/domain/exercise";
import {
  EXERCISE_ACCOUNTS,
  EXERCISE_CLOCK,
  EXERCISE_EVENTS,
  EXERCISE_MEANS,
  EXERCISE_SCENARIOS,
  EXERCISE_WORLD,
  EXERCISES_STORE,
  ExerciseWorldError,
  type ExerciseAccounts,
  type ExerciseClock,
  type ExerciseEvents,
  type ExerciseMeans,
  type ExerciseScenarios,
  type ExercisesStore,
  type ExerciseWorld,
  type PlayedScenario,
} from "@/modules/exercises/ports/exercises.ports";

export interface ExerciseView {
  id: string;
  name: string;
  goal: string;
  start: ExerciseStart;
  /** Le scénario joué, s'il y en a un (ADR 0108). */
  scenario: ExerciseScenario | null;
  status: "open" | "closed";
  openedAt: string;
  openedByName: string;
  closedAt: string | null;
  closedByName: string | null;
  lesson: string;
  participants: ExerciseParticipant[];
}

/** Ce qu'il faut pour ouvrir un exercice. `scenarioId` : le scénario du registre qu'il joue. */
export interface NewExercise {
  name: string;
  goal?: string;
  start: ExerciseStart;
  scenarioId?: string;
}

export interface ExercisesBoardView {
  exercises: ExerciseView[];
  /** L'exercice en cours : tout compte peut y entrer. */
  open: ExerciseView | null;
  /** Ce compte ouvre, ferme et efface. */
  canRun: boolean;
}

/** De quoi entrer : un jeton qui ne vaut que dans l'exercice. */
export interface ExercisePass {
  exercise: ExerciseView;
  access_token: string;
  role: string;
}

const viewOf = ({ openedBy: _openedBy, ...x }: Exercise): ExerciseView => x;

@Injectable()
export class ExercisesService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger("Exercices");
  private state: ExercisesState;

  constructor(
    @Inject(EXERCISES_STORE) private readonly store: ExercisesStore,
    @Inject(EXERCISE_WORLD) private readonly world: ExerciseWorld,
    @Inject(EXERCISE_ACCOUNTS) private readonly accounts: ExerciseAccounts,
    @Inject(EXERCISE_MEANS) private readonly means: ExerciseMeans,
    @Inject(EXERCISE_SCENARIOS) private readonly scenarios: ExerciseScenarios,
    @Inject(EXERCISE_EVENTS) private readonly events: ExerciseEvents,
    @Inject(EXERCISE_CLOCK) private readonly clock: ExerciseClock,
  ) {
    this.state = store.load();
  }

  /** Un exercice ouvert reprend avec la station, sans la faire attendre. */
  onApplicationBootstrap(): void {
    const open = currentExercise(this.state);
    if (open) void this.world.run(open.id, open.start).catch((e: Error) => this.log.error(`L'exercice « ${open.name} » n'a pas repris : ${e.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.world.stop();
  }

  board(canRun: boolean): ExercisesBoardView {
    const open = currentExercise(this.state);
    return { exercises: this.state.items.map(viewOf), open: open ? viewOf(open) : null, canRun };
  }

  /**
   * `readsScenarios` : le compte lit le registre des scénarios. Sans cela, il
   * n'en joue aucun : la référence d'une fiche ne doit rien lui apprendre.
   */
  async open(input: NewExercise, by: ExerciseActor, readsScenarios = false): Promise<ExerciseView> {
    const before = this.state;
    const played = this.playedOf(input.scenarioId, readsScenarios);
    const { state, exercise } = openExercise(before, { name: input.name, goal: input.goal, start: input.start, scenario: played?.scenario }, by, this.now());
    // Le registre d'abord : deux ouvertures au même instant n'en font qu'une.
    this.state = state;
    try {
      // L'exercice emporte la fiche qu'il joue : on l'y retrouve au registre des scénarios, et ses modèles se rejouent.
      this.world.prepare(exercise.id, { ...this.means.starting(exercise.start), ...(played ? { scenarios: played.starting } : {}) });
      await this.world.run(exercise.id, exercise.start);
    } catch (e) {
      // Rien ne s'est ouvert : le registre n'en garde pas de trace.
      this.state = { ...before, seq: state.seq };
      this.save();
      this.world.erase(exercise.id);
      throw e instanceof ExerciseWorldError ? e : new ExerciseWorldError((e as Error).message);
    }
    this.save();
    // La fiche du scénario garde la trace de l'exercice qui l'a joué.
    if (played) this.scenarios.note(played.scenario.id, exercise, by.username);
    this.events.opened(exercise, this.accounts.everyone().filter((m) => m !== by.username.toLowerCase()));
    this.events.changed();
    return viewOf(exercise);
  }

  /** Le scénario à jouer, ou la phrase qui dit pourquoi il ne se joue pas. */
  private playedOf(id: string | undefined, readsScenarios: boolean): PlayedScenario | undefined {
    const asked = id?.trim();
    if (!asked) return undefined;
    const played = readsScenarios ? this.scenarios.played(asked) : undefined;
    if (!played) throw new ExerciseValidationError("Scénario inconnu.");
    if (played.archived) throw new ExerciseValidationError("Un scénario archivé ne se joue pas : rouvrez-le d'abord.");
    return played;
  }

  async enter(id: string, who: { username: string; role: string; entity?: string }): Promise<ExercisePass> {
    const actor = { username: who.username, role: who.role, name: this.accounts.nameOf(who.username) };
    const { state, exercise } = joinExercise(this.state, id, actor, this.now());
    await this.world.run(exercise.id, exercise.start);
    // Un compte créé ou changé depuis l'ouverture entre avec ses droits d'aujourd'hui.
    this.world.admit(this.accounts.registry());
    const access_token = await this.world.pass(who.username, who.role, who.entity);
    if (state !== this.state) {
      this.state = joinExercise(this.state, id, actor, this.now()).state;
      this.save();
      this.events.changed();
    }
    return { exercise: viewOf(currentExercise(this.state) ?? exercise), access_token, role: who.role };
  }

  async close(id: string, lesson: string | undefined, by: ExerciseActor): Promise<ExerciseView> {
    const { state, exercise } = closeExercise(this.state, id, lesson, by, this.now());
    this.state = state;
    this.save();
    this.events.closed(exercise, by);
    this.events.changed();
    await this.world.stop();
    return viewOf(exercise);
  }

  async reopen(id: string): Promise<ExerciseView> {
    const before = this.state;
    const { state, exercise } = reopenExercise(before, id);
    this.state = state;
    try {
      await this.world.run(exercise.id, exercise.start);
    } catch (e) {
      this.state = before;
      throw e;
    }
    this.save();
    this.events.changed();
    return viewOf(exercise);
  }

  erase(id: string): void {
    this.state = eraseExercise(this.state, id);
    this.save();
    this.world.erase(id);
    this.events.changed();
  }

  /** L'exercice dont le monde peut être servi ; sinon la phrase qui dit pourquoi. */
  assertOpen(): Exercise {
    const open = currentExercise(this.state);
    if (!open) throw new ExerciseConflictError("Aucun exercice n'est ouvert.");
    return open;
  }

  private save(): void {
    this.store.save(this.state);
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
