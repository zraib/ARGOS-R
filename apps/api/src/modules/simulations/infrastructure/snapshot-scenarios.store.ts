// ============================================================================
// IRIS — le registre des scénarios enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `scenarios.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreScenariosState, type ScenariosState } from "@/modules/simulations/domain/scenarios";
import { demoScenariosState, withoutDemo } from "@/modules/simulations/infrastructure/demo-scenarios";
import type { ScenariosStore } from "@/modules/simulations/ports/scenarios.ports";

const NAME = "scenarios";

export class SnapshotScenariosStore implements ScenariosStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): ScenariosState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoScenariosState(this.now()) : restoreScenariosState(null);
    const state = restoreScenariosState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} scénario${removed > 1 ? "s" : ""} du registre des scénarios`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: ScenariosState): void {
    saveDevState(NAME, state);
  }
}
