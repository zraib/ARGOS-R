// ============================================================================
// IRIS — module de la liste nominative et du parc de véhicules des unités (voir domain/roster.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { RosterController } from "@/modules/roster/http/roster.controller";
import { DomainUnits, RealtimeRosterEvents, SystemClock, UsersDirectory } from "@/modules/roster/infrastructure/adapters";
import { RosterRegistrar } from "@/modules/roster/infrastructure/registrar";
import { SnapshotRosterStore } from "@/modules/roster/infrastructure/snapshot-roster.store";
import { ROSTER_CLOCK, ROSTER_DIRECTORY, ROSTER_EVENTS, ROSTER_STORE, ROSTER_UNITS } from "@/modules/roster/ports/roster.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [RosterController],
  providers: [
    { provide: ROSTER_STORE, useFactory: () => new SnapshotRosterStore() },
    { provide: ROSTER_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: ROSTER_UNITS, useFactory: (domain: DomainService) => new DomainUnits(domain), inject: [DomainService] },
    {
      provide: ROSTER_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeRosterEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    { provide: ROSTER_CLOCK, useClass: SystemClock },
    RosterService,
    RosterRegistrar,
  ],
  exports: [RosterService],
})
export class RosterModule {}
