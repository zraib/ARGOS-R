// ============================================================================
// IRIS — le registre des exercices, enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `exercises.json`). Ce qui se passe
// DANS un exercice est ailleurs : voir child-world.ts.
// ============================================================================

import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreExercisesState, type ExercisesState } from "@/modules/exercises/domain/exercise";
import type { ExercisesStore } from "@/modules/exercises/ports/exercises.ports";

const NAME = "exercises";

export class SnapshotExercisesStore implements ExercisesStore {
  load(): ExercisesState {
    return restoreExercisesState(loadDevState<unknown>(NAME, null));
  }

  save(state: ExercisesState): void {
    saveDevState(NAME, state);
  }
}
