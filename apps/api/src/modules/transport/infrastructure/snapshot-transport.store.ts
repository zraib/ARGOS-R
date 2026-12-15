// ============================================================================
// IRIS — les mouvements de transport enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `transport.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreTransportState, type TransportState } from "@/modules/transport/domain/movement";
import { demoTransportState, withoutDemo } from "@/modules/transport/infrastructure/demo-transport";
import type { TransportStore } from "@/modules/transport/ports/transport.ports";

const NAME = "transport";

export class SnapshotTransportStore implements TransportStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): TransportState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoTransportState(this.now()) : restoreTransportState(null);
    const state = restoreTransportState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} mouvement${removed > 1 ? "s" : ""} de transport`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: TransportState): void {
    saveDevState(NAME, state);
  }
}
