// ============================================================================
// IRIS — les points d'opération enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `points.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyPointsState, restorePointsState, type PointsState } from "@/modules/points/domain/points";
import { demoPointsState } from "@/modules/points/infrastructure/demo-points";
import type { PointsStore } from "@/modules/points/ports/points.ports";

const NAME = "points";

export class SnapshotPointsStore implements PointsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): PointsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoPointsState(this.now()) : emptyPointsState();
    const state = restorePointsState(raw);
    if (demo) return state;
    const items = state.items.filter((p) => p.seeded !== true);
    const removed = state.items.length - items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} point${removed > 1 ? "s" : ""} d'opération`]);
      logDemoRemovals();
      this.save({ ...state, items });
    }
    return { ...state, items };
  }

  save(state: PointsState): void {
    saveDevState(NAME, state);
  }
}
