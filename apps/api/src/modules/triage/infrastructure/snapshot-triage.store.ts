// ============================================================================
// IRIS — le triage enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `triage.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreTriageState, type TriageState } from "@/modules/triage/domain/triage";
import { demoTriageState, withoutDemo } from "@/modules/triage/infrastructure/demo-triage";
import type { TriageStore } from "@/modules/triage/ports/triage.ports";

const NAME = "triage";

export class SnapshotTriageStore implements TriageStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): TriageState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoTriageState(this.now()) : restoreTriageState(null);
    const state = restoreTriageState(raw);
    if (demo) return state;
    const { state: kept, points, victims } = withoutDemo(state);
    if (points + victims > 0) {
      const parts = [
        ...(victims > 0 ? [`${victims} fiche${victims > 1 ? "s" : ""} de triage`] : []),
        ...(points > 0 ? [`${points} point${points > 1 ? "s" : ""} de tri`] : []),
      ];
      noteDemoRemoval(parts);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: TriageState): void {
    saveDevState(NAME, state);
  }
}
