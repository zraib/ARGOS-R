// ============================================================================
// IRIS — les briefings enregistrés avec l'état des modules (`state_snapshots`
// en base, ou le fichier `briefings.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyBriefings, restoreBriefings, type BriefingsState } from "@/modules/briefings/domain/briefings";
import { demoBriefings } from "@/modules/briefings/infrastructure/demo-briefings";
import type { BriefingsStore } from "@/modules/briefings/ports/briefings.ports";

const NAME = "briefings";

export class SnapshotBriefingsStore implements BriefingsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): BriefingsState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoBriefings(this.now()) : emptyBriefings();
    const state = restoreBriefings(raw);
    if (demo) return state;
    const briefings = state.briefings.filter((b) => b.seeded !== true);
    const removed = state.briefings.length - briefings.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} briefing${removed > 1 ? "s" : ""}`]);
      logDemoRemovals();
      this.save({ ...state, briefings });
    }
    return { ...state, briefings };
  }

  save(state: BriefingsState): void {
    saveDevState(NAME, state);
  }
}
