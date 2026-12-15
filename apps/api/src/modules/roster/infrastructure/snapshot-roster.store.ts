// ============================================================================
// IRIS — la liste nominative et le parc de véhicules enregistrés avec l'état
// des modules (`state_snapshots` en base, ou le fichier `roster.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreRosterState, type RosterState } from "@/modules/roster/domain/roster";
import { demoRosterState, withoutDemo } from "@/modules/roster/infrastructure/demo-roster";
import type { RosterStore } from "@/modules/roster/ports/roster.ports";

const NAME = "roster";

export class SnapshotRosterStore implements RosterStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): RosterState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoRosterState(this.now()) : restoreRosterState(null);
    const state = restoreRosterState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed.members + removed.vehicles > 0) {
      const lines: string[] = [];
      if (removed.members > 0) lines.push(`${removed.members} personne${removed.members > 1 ? "s" : ""} de liste nominative`);
      if (removed.vehicles > 0) lines.push(`${removed.vehicles} véhicule${removed.vehicles > 1 ? "s" : ""}`);
      noteDemoRemoval(lines);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: RosterState): void {
    saveDevState(NAME, state);
  }
}
