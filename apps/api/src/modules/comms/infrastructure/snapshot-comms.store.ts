// ============================================================================
// IRIS — les échanges enregistrés avec l'état des modules (`state_snapshots` en
// base, ou le fichier `comms.json`).
// ============================================================================

import { demoDataEnabled, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyCommsState, restoreCommsState, type CommsState } from "@/modules/comms/domain/conversations";
import { demoCommsState, withoutDemo } from "@/modules/comms/infrastructure/demo-comms";
import { fromLegacy, isLegacy } from "@/modules/comms/infrastructure/legacy";
import type { CommsStore } from "@/modules/comms/ports/comms.ports";

const NAME = "comms";

export class SnapshotCommsStore implements CommsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): CommsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoCommsState(this.now()) : emptyCommsState();
    if (isLegacy(raw)) {
      const state = fromLegacy(raw);
      this.save(state);
      return state;
    }
    const state = restoreCommsState(raw);
    if (demo) return state;
    const bare = withoutDemo(state);
    if (bare.removed > 0) {
      noteDemoRemoval([`${bare.removed} message${bare.removed > 1 ? "s" : ""} d'exemple`]);
      this.save(bare.state);
    }
    return bare.state;
  }

  save(state: CommsState): void {
    saveDevState(NAME, state);
  }
}
