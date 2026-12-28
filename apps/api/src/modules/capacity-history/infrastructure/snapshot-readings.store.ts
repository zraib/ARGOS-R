// ============================================================================
// IRIS — les relevés de capacité dans l'instantané persistant
// ============================================================================

import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreReadings, type ReadingsState } from "@/modules/capacity-history/domain/readings";
import type { ReadingsStore } from "@/modules/capacity-history/ports/capacity-history.ports";

const NAME = "capacity-history";

export class SnapshotReadingsStore implements ReadingsStore {
  load(): ReadingsState {
    return restoreReadings(loadDevState<unknown>(NAME, null));
  }

  save(state: ReadingsState): void {
    saveDevState(NAME, state);
  }
}
