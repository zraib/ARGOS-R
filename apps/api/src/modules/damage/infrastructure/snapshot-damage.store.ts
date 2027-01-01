// ============================================================================
// IRIS — le relevé des dommages enregistré avec l'état des modules
// (`state_snapshots` en base, ou le fichier `damage.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { restoreDamageState, type DamageState } from "@/modules/damage/domain/damage";
import { demoDamageState, placedDemo, withoutDemo } from "@/modules/damage/infrastructure/demo-damage";
import type { DamageStore } from "@/modules/damage/ports/damage.ports";

const NAME = "damage";

export class SnapshotDamageStore implements DamageStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): DamageState {
    const raw = loadDevState<unknown>(NAME, null);
    const demo = demoDataEnabled();
    if (raw === null) {
      if (!demo) return restoreDamageState(null);
      // Gardé dès le premier démarrage : redaté au suivant, un constat passerait après l'annonce qui l'a suivi.
      const first = demoDamageState(this.now());
      this.save(first);
      return first;
    }
    const state = restoreDamageState(raw);
    if (demo) {
      const placed = placedDemo(state, this.now());
      if (placed) this.save(placed);
      return placed ?? state;
    }
    const { state: kept, removed } = withoutDemo(state);
    if (removed > 0) {
      noteDemoRemoval([`${removed} fiche${removed > 1 ? "s" : ""} du relevé des dommages`]);
      logDemoRemovals();
      this.save(kept);
    }
    return kept;
  }

  save(state: DamageState): void {
    saveDevState(NAME, state);
  }
}
