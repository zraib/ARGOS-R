// ============================================================================
// IRIS — le tableau ORSEC enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `orsec.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreOrsecState, type OrsecState } from "@/modules/orsec/domain/orsec";
import { demoOrsecState, refreshDemo, withoutDemo } from "@/modules/orsec/infrastructure/demo-orsec";
import type { OrsecStore } from "@/modules/orsec/ports/orsec.ports";

const NAME = "orsec";

export class SnapshotOrsecStore implements OrsecStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): OrsecState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoOrsecState(this.now()) : restoreOrsecState(null);
    const state = restoreOrsecState(raw);
    if (demo) return refreshDemo(state, this.now());
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} élément${removed > 1 ? "s" : ""} du tableau ORSEC`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: OrsecState): void {
    saveDevState(NAME, state);
  }
}
