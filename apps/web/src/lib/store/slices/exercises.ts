// ============================================================================
// lib/store/slices/exercises.ts — les exercices de la station (ADR 0060)
//
// Le registre se lit dans le réel, et là seulement. `exercise` dit si CET
// onglet est dans un exercice ; entrer et sortir rechargent la page.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api, station } from "@/lib/api";
import type { ExerciseView, ExercisesBoardView } from "@/lib/exercises";
import { takeSeat, type ExerciseSeat } from "@/lib/exercise-seat";
import { mayRead } from "@/lib/permissions";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";

export interface ExercisesSlice {
  /** L'exercice où se trouve l'onglet ; `null` dans le réel. */
  exercise: ExerciseSeat | null;
  /** Le registre ; `null` tant qu'il n'a pas été lu, et toujours dans un exercice. */
  exercisesBoard: ExercisesBoardView | null;
  exercisesFailed: boolean;
  loadExercises: () => Promise<void>;
  /** Ouvrir, fermer, rouvrir : le registre est relu. */
  exerciseAct: (send: () => Answer<ExerciseView>) => Promise<CommandResult<ExerciseView>>;
  eraseExercise: (id: string) => Promise<CommandResult<unknown>>;
  /** Prend place dans l'exercice ; la page se recharge si la station a dit oui. */
  enterExercise: (id: string) => Promise<CommandResult<unknown>>;
}

export const createExercisesSlice: StateCreator<ArgosState, [], [], ExercisesSlice> = (set, get) => ({
  exercise: null,
  exercisesBoard: null,
  exercisesFailed: false,
  loadExercises: async () => {
    if (get().exercise || !mayRead(get().permissions, "exercises:view")) return set({ exercisesBoard: null });
    const res = await api.getExercises().catch(() => null);
    if (res?.data) set({ exercisesBoard: res.data, exercisesFailed: false });
    else if (res?.response.status === 403) set({ exercisesBoard: null });
    else set({ exercisesFailed: true });
  },
  exerciseAct: async (send) => {
    const res = await run(send);
    await get().loadExercises();
    return res;
  },
  eraseExercise: async (id) => {
    // Effacer ne rend pas de fiche : une réponse vide et réussie vaut un oui.
    const res = await run<unknown>(() => api.eraseExercise(id).then((r) => (r.response.ok ? { data: null, response: r.response } : r)));
    await get().loadExercises();
    return res;
  },
  enterExercise: async (id) => {
    const res = await run(() => station.enterExercise(id));
    if (!res.ok) {
      await get().loadExercises();
      return res;
    }
    // Le flux du réel se ferme avant : on ne reste pas « en ligne » dans un monde qu'on quitte.
    get().rtDisconnect();
    takeSeat(res.data.exercise, res.data.access_token);
    window.location.assign("/");
    return res;
  },
});
