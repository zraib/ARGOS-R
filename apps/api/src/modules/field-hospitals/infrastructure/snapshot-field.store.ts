// ============================================================================
// IRIS — les hôpitaux de campagne enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `field-hospitals.json`).
// ============================================================================
import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreFieldState, type FieldState } from "@/modules/field-hospitals/domain/field-hospital";
import { demoFieldState, withDemoSpecialties, withoutDemo } from "@/modules/field-hospitals/infrastructure/demo-field-hospitals";
import type { FieldStore } from "@/modules/field-hospitals/ports/field-hospitals.ports";

const NAME = "field-hospitals";

export class SnapshotFieldStore implements FieldStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): FieldState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoFieldState(this.now()) : restoreFieldState(null);
    const state = restoreFieldState(raw);
    if (demo) return withDemoSpecialties(state);
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} hôpita${removed > 1 ? "ux" : "l"} de campagne`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: FieldState): void {
    saveDevState(NAME, state);
  }
}
