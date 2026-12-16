// ============================================================================
// IRIS — la liste nominative et le parc de véhicules dans l'instantané persistant
//
// Démonstration (`SEED_DEMO_DATA=on`) : chaque version du jeu est semée une
// fois — une station qui avait la première (les unités) reçoit la seconde
// (hôpitaux, abris, sites mortuaires) à la montée de version. Démonstration
// coupée : les fiches qui en restent sont retirées, celles des opérateurs
// gardées.
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreRosterState, type RosterState } from "@/modules/roster/domain/roster";
import { ROSTER_DEMO_VERSION, demoRosterState, topUpDemo, withoutDemo } from "@/modules/roster/infrastructure/demo-roster";
import type { RosterStore } from "@/modules/roster/ports/roster.ports";

const NAME = "roster";

export class SnapshotRosterStore implements RosterStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): RosterState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoRosterState(this.now()) : restoreRosterState(null);
    const state = restoreRosterState(raw);
    if (demo) {
      if (state.demoVersion >= ROSTER_DEMO_VERSION) return state;
      const topped = topUpDemo(state, this.now());
      this.save(topped);
      return topped;
    }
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
