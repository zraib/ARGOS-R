// ============================================================================
// IRIS — module du registre des scénarios (voir domain/scenarios.ts, ADR 0100)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { ScenariosService } from "@/modules/simulations/application/scenarios.service";
import { ScenariosController } from "@/modules/simulations/http/scenarios.controller";
import { RealtimeScenariosEvents, StationRegisters, SystemClock, UsersDirectory } from "@/modules/simulations/infrastructure/adapters";
import { SnapshotScenariosStore } from "@/modules/simulations/infrastructure/snapshot-scenarios.store";
import { SCENARIOS_CLOCK, SCENARIOS_DIRECTORY, SCENARIOS_EVENTS, SCENARIOS_REGISTERS, SCENARIOS_STORE } from "@/modules/simulations/ports/scenarios.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [ScenariosController],
  providers: [
    { provide: SCENARIOS_STORE, useFactory: () => new SnapshotScenariosStore() },
    { provide: SCENARIOS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: SCENARIOS_REGISTERS, useFactory: (domain: DomainService) => new StationRegisters(domain), inject: [DomainService] },
    {
      provide: SCENARIOS_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeScenariosEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    { provide: SCENARIOS_CLOCK, useClass: SystemClock },
    ScenariosService,
  ],
  exports: [ScenariosService],
})
export class SimulationsModule {}
