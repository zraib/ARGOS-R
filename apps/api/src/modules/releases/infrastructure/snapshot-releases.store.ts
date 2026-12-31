// ============================================================================
// IRIS — les communiqués enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `releases.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyReleasesState, restoreReleasesState, type ReleasesState } from "@/modules/releases/domain/releases";
import { demoReleasesState } from "@/modules/releases/infrastructure/demo-releases";
import type { ReleasesStore } from "@/modules/releases/ports/releases.ports";

const NAME = "releases";

export class SnapshotReleasesStore implements ReleasesStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): ReleasesState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoReleasesState(this.now()) : emptyReleasesState();
    const state = restoreReleasesState(raw);
    if (demo) return state;
    const items = state.items.filter((p) => p.seeded !== true);
    const removed = state.items.length - items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} communiqué${removed > 1 ? "s" : ""}`]);
      logDemoRemovals();
      this.save({ ...state, items });
    }
    return { ...state, items };
  }

  save(state: ReleasesState): void {
    saveDevState(NAME, state);
  }
}
