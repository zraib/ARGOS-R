// ============================================================================
// IRIS — le registre des engagements dans l'instantané persistant
// ============================================================================

import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreEngagementsState, type EngagementsState } from "@/modules/engagements/domain/engagements";
import type { EngagementsStore } from "@/modules/engagements/ports/engagements.ports";

const NAME = "engagements";

export class SnapshotEngagementsStore implements EngagementsStore {
  load(): EngagementsState {
    return restoreEngagementsState(loadDevState<unknown>(NAME, null));
  }

  save(state: EngagementsState): void {
    saveDevState(NAME, state);
  }
}
