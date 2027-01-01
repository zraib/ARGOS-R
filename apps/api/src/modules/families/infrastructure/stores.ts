// ============================================================================
// IRIS — les familles des abris, les arrivées annoncées et les recherches de
// proches, enregistrées avec l'état des modules (`state_snapshots` en base, ou
// les fichiers `households.json`, `arrivals.json` et `relatives.json`).
// ============================================================================

import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { emptyArrivals, restoreArrivals, type ArrivalsState } from "@/modules/families/domain/arrivals";
import { emptyHouseholds, restoreHouseholds, type HouseholdsState } from "@/modules/families/domain/households";
import { emptyRequests, restoreRequests, type RequestsState } from "@/modules/families/domain/relatives";
import { demoArrivals, demoHouseholds, demoRequests } from "@/modules/families/infrastructure/demo-families";
import type { ArrivalsStore, HouseholdsStore, RequestsStore } from "@/modules/families/ports/families.ports";

interface Rows {
  items: { seeded?: boolean }[];
}

/** Relit un registre ; sans données de démonstration, les lignes semées que personne n'a touchées partent. */
function reload<S extends Rows>(name: string, what: (n: number) => string, start: () => S, restore: (raw: unknown) => S): S {
  const raw = loadDevState<unknown>(name, null);
  if (raw === null) return start();
  const state = restore(raw);
  if (demoDataEnabled()) return state;
  const items = state.items.filter((x) => x.seeded !== true);
  const removed = state.items.length - items.length;
  if (removed === 0) return state;
  const kept = { ...state, items };
  noteDemoRemoval([what(removed)]);
  logDemoRemovals();
  saveDevState(name, kept);
  return kept;
}

export class SnapshotHouseholdsStore implements HouseholdsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): HouseholdsState {
    return reload("households", (n) => `${n} famille${n > 1 ? "s" : ""} d'abri`, () => (demoDataEnabled() ? demoHouseholds(this.now()) : emptyHouseholds()), restoreHouseholds);
  }

  save(state: HouseholdsState): void {
    saveDevState("households", state);
  }
}

export class SnapshotRequestsStore implements RequestsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): RequestsState {
    return reload("relatives", (n) => `${n} recherche${n > 1 ? "s" : ""} de proche`, () => (demoDataEnabled() ? demoRequests(this.now()) : emptyRequests()), restoreRequests);
  }

  save(state: RequestsState): void {
    saveDevState("relatives", state);
  }
}

export class SnapshotArrivalsStore implements ArrivalsStore {
  constructor(private readonly now: () => Date = () => new Date()) {}

  load(): ArrivalsState {
    return reload("arrivals", (n) => `${n} arrivée${n > 1 ? "s" : ""} annoncée${n > 1 ? "s" : ""}`, () => (demoDataEnabled() ? demoArrivals(this.now()) : emptyArrivals()), restoreArrivals);
  }

  save(state: ArrivalsState): void {
    saveDevState("arrivals", state);
  }
}
