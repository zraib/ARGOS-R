// ============================================================================
// IRIS — les mains courantes enregistrées avec l'état des modules
// (`state_snapshots` en base, ou le fichier `logbook.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyLogbook, restoreLogbook, type LogbookState } from "@/modules/logbook/domain/logbook";
import { demoLogbook } from "@/modules/logbook/infrastructure/demo-logbook";
import type { LogbookStore } from "@/modules/logbook/ports/logbook.ports";

const NAME = "logbook";

export class SnapshotLogbookStore implements LogbookStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): LogbookState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoLogbook(this.now()) : emptyLogbook();
    const state = restoreLogbook(raw);
    if (demo) return state;
    const entries = state.entries.filter((e) => e.seeded !== true);
    const removed = state.entries.length - entries.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} ligne${removed > 1 ? "s" : ""} de main courante`]);
      logDemoRemovals();
      this.save({ ...state, entries });
    }
    return { ...state, entries };
  }

  save(state: LogbookState): void {
    saveDevState(NAME, state);
  }
}
