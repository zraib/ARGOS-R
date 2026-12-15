// ============================================================================
// IRIS — la file du répartiteur enregistrée avec l'état des modules
// (`state_snapshots` en base, ou le fichier `dispatch.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreDispatchState, type DispatchState } from "@/modules/dispatch/domain/needs";
import { demoDispatchState, withoutDemo } from "@/modules/dispatch/infrastructure/demo-dispatch";
import type { DispatchStore } from "@/modules/dispatch/ports/dispatch.ports";

const NAME = "dispatch";

export class SnapshotDispatchStore implements DispatchStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): DispatchState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoDispatchState(this.now()) : restoreDispatchState(null);
    const state = restoreDispatchState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} besoin${removed > 1 ? "s" : ""} de la file du répartiteur`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: DispatchState): void {
    saveDevState(NAME, state);
  }
}
