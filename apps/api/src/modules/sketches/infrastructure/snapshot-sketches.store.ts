// ============================================================================
// IRIS — les croquis enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `sketches.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptySketchesState, restoreSketchesState, type SketchesState } from "@/modules/sketches/domain/sketches";
import { demoSketchesState } from "@/modules/sketches/infrastructure/demo-sketches";
import type { SketchesStore } from "@/modules/sketches/ports/sketches.ports";

const NAME = "sketches";

export class SnapshotSketchesStore implements SketchesStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): SketchesState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoSketchesState(this.now()) : emptySketchesState();
    const state = restoreSketchesState(raw);
    if (demo) return state;
    const items = state.items.filter((s) => s.seeded !== true);
    const removed = state.items.length - items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} croquis`]);
      logDemoRemovals();
      this.save({ ...state, items });
    }
    return { ...state, items };
  }

  save(state: SketchesState): void {
    saveDevState(NAME, state);
  }
}
