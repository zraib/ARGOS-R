// ============================================================================
// IRIS — adaptateurs des exercices vers le reste de l'API
// ============================================================================

import { flushDevState, loadDevState } from "@/common/dev-store";
import type { DomainService } from "@/modules/domain/domain.service";
import type { Exercise, ExerciseStart } from "@/modules/exercises/domain/exercise";
import { restedDomain, restedFieldHospitals, restedFieldStock, restedPlans, restedRoster } from "@/modules/exercises/domain/starting-means";
import type { AccountRegistry, ExerciseAccounts, ExerciseClock, ExerciseEvents, ExerciseMeans, ExerciseScenarios, PlayedScenario, StartingState } from "@/modules/exercises/ports/exercises.ports";
import { SnapshotFieldStore } from "@/modules/field-hospitals/infrastructure/snapshot-field.store";
import { SnapshotFieldStockStore } from "@/modules/field-stock/infrastructure/snapshot-field-stock.store";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import { SnapshotPlansStore } from "@/modules/plans/infrastructure/snapshot-plans.store";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { SnapshotRosterStore } from "@/modules/roster/infrastructure/snapshot-roster.store";
import type { ScenariosService } from "@/modules/simulations/application/scenarios.service";

export class StationAccounts implements ExerciseAccounts {
  constructor(private readonly users: Pick<UsersService, "registryForExercise" | "ownProfile" | "everyone" | "isSuspended">) {}

  registry(): AccountRegistry {
    return { ...this.users.registryForExercise() };
  }

  nameOf(username: string): string {
    return accountName(this.users, username);
  }

  everyone(): string[] {
    return this.users.everyone().map((m) => m.toLowerCase());
  }

  isActive(username: string): boolean {
    return !this.users.isSuspended(username);
  }
}

/** Réglages et relevés publics : les mêmes des deux côtés, pour ne pas les redemander aux services extérieurs. */
const SHARED = ["incident-types", "seismic-alert-config", "seismic-notified", "assistant", "weather-grid", "weather-grid-world", "weather-provinces", "floods"] as const;

export class StationMeans implements ExerciseMeans {
  constructor(
    private readonly domain: Pick<DomainService, "stateToSave">,
    private readonly accounts: ExerciseAccounts,
  ) {}

  starting(start: ExerciseStart): StartingState {
    // Ce qui attend encore d'être écrit compte aussi.
    void flushDevState();
    const out: StartingState = { iam: this.accounts.registry() };
    for (const name of SHARED) {
      const data = loadDevState<unknown>(name, null);
      if (data !== null) out[name] = data;
    }
    if (start === "sample") return out;
    const fields = new SnapshotFieldStore().load();
    const openedAt = (id: string) => fields.hospitals.find((f) => f.id === id)?.deployedAt;
    return {
      ...out,
      domain: restedDomain({ ...this.domain.stateToSave() }),
      roster: restedRoster({ ...new SnapshotRosterStore().load() }),
      "field-hospitals": restedFieldHospitals({ ...fields }),
      "field-stock": restedFieldStock({ ...new SnapshotFieldStockStore(openedAt).load() }),
      plans: restedPlans({ ...new SnapshotPlansStore().load() }),
    };
  }
}

/** Le registre des scénarios de la station (ADR 0108). */
export class RegisterScenarios implements ExerciseScenarios {
  constructor(private readonly register: Pick<ScenariosService, "find" | "exerciseStart" | "noteExercise">) {}

  played(id: string): PlayedScenario | undefined {
    const found = this.register.find(id);
    const starting = found && this.register.exerciseStart(id);
    if (!found || !starting) return undefined;
    return { scenario: { id: found.id, name: found.name, hazard: found.hazard }, archived: found.status === "archived", starting };
  }

  note(scenarioId: string, exercise: Pick<Exercise, "id" | "name">, by: string): void {
    this.register.noteExercise(scenarioId, exercise.id, exercise.name, by);
  }
}

export class AccountExerciseEvents implements ExerciseEvents {
  constructor(
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  opened(x: Exercise, to: readonly string[]): void {
    if (to.length === 0) return;
    this.notices.push(to, { kind: "exercise", step: "opened", exerciseId: x.id, name: x.name, byName: x.openedByName, ...(x.goal ? { note: x.goal } : {}) });
  }

  closed(x: Exercise, by: { username: string; name: string }): void {
    const to = x.participants.map((p) => p.username).filter((m) => m.toLowerCase() !== by.username.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, { kind: "exercise", step: "closed", exerciseId: x.id, name: x.name, byName: by.name, ...(x.lesson ? { note: x.lesson.slice(0, 400) } : {}) });
  }

  changed(): void {
    this.realtime?.emit({ kind: "exercises" });
  }
}

export class SystemClock implements ExerciseClock {
  now(): Date {
    return new Date();
  }
}
