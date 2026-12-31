// ============================================================================
// IRIS — les tracés enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `tracings.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyTracingsState, restoreTracingsState, type TracingsState } from "@/modules/tracings/domain/tracings";
import { demoTracingsState } from "@/modules/tracings/infrastructure/demo-tracings";
import type { TracingsStore } from "@/modules/tracings/ports/tracings.ports";

const NAME = "tracings";

export class SnapshotTracingsStore implements TracingsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): TracingsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoTracingsState(this.now()) : emptyTracingsState();
    const state = restoreTracingsState(raw);
    if (demo) return state;
    const items = state.items.filter((t) => t.seeded !== true);
    const removed = state.items.length - items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} tracé${removed > 1 ? "s" : ""}`]);
      logDemoRemovals();
      this.save({ ...state, items });
    }
    return { ...state, items };
  }

  save(state: TracingsState): void {
    saveDevState(NAME, state);
  }
}
