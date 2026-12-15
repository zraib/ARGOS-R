// ============================================================================
// IRIS — le journal des mouvements de stock enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `inventory.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreInventoryState, type InventoryState } from "@/modules/inventory/domain/movements";
import { demoInventoryState, withoutDemo } from "@/modules/inventory/infrastructure/demo-inventory";
import type { InventoryStore } from "@/modules/inventory/ports/inventory.ports";

const NAME = "inventory";

export class SnapshotInventoryStore implements InventoryStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): InventoryState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoInventoryState(this.now()) : restoreInventoryState(null);
    const state = restoreInventoryState(raw);
    if (demo) return state;
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} mouvement${removed > 1 ? "s" : ""} de stock`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: InventoryState): void {
    saveDevState(NAME, state);
  }
}
