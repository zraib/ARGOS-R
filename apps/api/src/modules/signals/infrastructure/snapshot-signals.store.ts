// ============================================================================
// IRIS — les signalements enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `signals.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptySignalsState, restoreSignalsState, type SignalsState } from "@/modules/signals/domain/signals";
import { demoSignalsState } from "@/modules/signals/infrastructure/demo-signals";
import type { SignalsStore } from "@/modules/signals/ports/signals.ports";

const NAME = "signals";

export class SnapshotSignalsStore implements SignalsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): SignalsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoSignalsState(this.now()) : emptySignalsState();
    const state = restoreSignalsState(raw);
    if (demo) return state;
    const items = state.items.filter((s) => s.seeded !== true);
    const removed = state.items.length - items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} signalement${removed > 1 ? "s" : ""}`]);
      logDemoRemovals();
      this.save({ ...state, items });
    }
    return { ...state, items };
  }

  save(state: SignalsState): void {
    saveDevState(NAME, state);
  }
}
