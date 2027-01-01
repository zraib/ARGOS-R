// ============================================================================
// IRIS — module des exercices (voir domain/exercise.ts, ADR 0060)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { ExercisesService } from "@/modules/exercises/application/exercises.service";
import { ExercisesController } from "@/modules/exercises/http/exercises.controller";
import { AccountExerciseEvents, RegisterScenarios, StationAccounts, StationMeans, SystemClock } from "@/modules/exercises/infrastructure/adapters";
import { ChildProcessWorld } from "@/modules/exercises/infrastructure/child-world";
import { SnapshotExercisesStore } from "@/modules/exercises/infrastructure/snapshot-exercises.store";
import { EXERCISE_ACCOUNTS, EXERCISE_CLOCK, EXERCISE_EVENTS, EXERCISE_MEANS, EXERCISE_SCENARIOS, EXERCISE_WORLD, EXERCISES_STORE, type ExerciseAccounts } from "@/modules/exercises/ports/exercises.ports";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { ScenariosService } from "@/modules/simulations/application/scenarios.service";
import { SimulationsModule } from "@/modules/simulations/simulations.module";

@Module({
  imports: [IamModule, DomainModule, SimulationsModule],
  controllers: [ExercisesController],
  providers: [
    { provide: EXERCISES_STORE, useClass: SnapshotExercisesStore },
    { provide: EXERCISE_WORLD, useFactory: () => new ChildProcessWorld() },
    { provide: EXERCISE_ACCOUNTS, useFactory: (users: UsersService) => new StationAccounts(users), inject: [UsersService] },
    { provide: EXERCISE_MEANS, useFactory: (domain: DomainService, accounts: ExerciseAccounts) => new StationMeans(domain, accounts), inject: [DomainService, EXERCISE_ACCOUNTS] },
    {
      provide: EXERCISE_EVENTS,
      useFactory: (notices: NoticesService, rt?: RealtimeService) => new AccountExerciseEvents(notices, rt),
      inject: [NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: EXERCISE_SCENARIOS, useFactory: (scenarios: ScenariosService) => new RegisterScenarios(scenarios), inject: [ScenariosService] },
    { provide: EXERCISE_CLOCK, useClass: SystemClock },
    ExercisesService,
  ],
})
export class ExercisesModule {}
