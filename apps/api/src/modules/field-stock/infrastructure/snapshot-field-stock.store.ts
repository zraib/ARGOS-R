// ============================================================================
// IRIS — le stock des hôpitaux de campagne, enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `field-stock.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyStockState, restoreStockState, type FieldStockState } from "@/modules/field-stock/domain/field-stock";
import { demoStockState } from "@/modules/field-stock/infrastructure/demo-field-stock";
import type { FieldStockStore } from "@/modules/field-stock/ports/field-stock.ports";

const NAME = "field-stock";

export class SnapshotFieldStockStore implements FieldStockStore {
  constructor(
    /** Le déploiement de chaque hôpital de campagne, pour dater la démonstration. */
    private readonly openedAt: (fieldId: string) => string | undefined,
    private readonly now: () => Date = () => new Date(),
  ) {}

  load(): FieldStockState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) return demo ? demoStockState(this.now(), this.openedAt) : emptyStockState();
    const state = restoreStockState(raw);
    if (demo) return state;
    const kept = { ...state, items: state.items.filter((i) => i.seeded !== true), slips: state.slips.filter((s) => s.seeded !== true) };
    const removed = state.items.length - kept.items.length;
    if (removed > 0) {
      noteDemoRemoval([`${removed} article${removed > 1 ? "s" : ""} de stock d'hôpital de campagne`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: FieldStockState): void {
    saveDevState(NAME, state);
  }
}
