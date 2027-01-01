// ============================================================================
// IRIS — le registre des plans enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `plans.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restorePlansState, type PlansState } from "@/modules/plans/domain/plans";
import { demoPlansState, refreshDemo, withoutDemo } from "@/modules/plans/infrastructure/demo-plans";
import type { PlansStore } from "@/modules/plans/ports/plans.ports";

const NAME = "plans";

export class SnapshotPlansStore implements PlansStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): PlansState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoPlansState(this.now()) : restorePlansState(null);
    const state = restorePlansState(demo ? refreshDemo(raw, this.now()) : raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} plan${removed > 1 ? "s" : ""} du registre des plans`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: PlansState): void {
    saveDevState(NAME, state);
  }
}
