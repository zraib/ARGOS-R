// ============================================================================
// IRIS — les formulaires ICS enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `ics.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreIcsState, type IcsState } from "@/modules/ics/domain/ics";
import { demoIcsState, withoutDemo } from "@/modules/ics/infrastructure/demo-ics";
import type { IcsStore } from "@/modules/ics/ports/ics.ports";

const NAME = "ics";

export class SnapshotIcsStore implements IcsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): IcsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoIcsState(this.now()) : restoreIcsState(null);
    const state = restoreIcsState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} formulaire${removed > 1 ? "s" : ""} ICS`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: IcsState): void {
    saveDevState(NAME, state);
  }
}
