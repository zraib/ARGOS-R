// ============================================================================
// IRIS — module de la liste nominative et du parc de véhicules des entités (voir domain/roster.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { ROSTER_CONTROLLERS } from "@/modules/roster/http/roster.controller";
import { DomainHolders, RealtimeRosterEvents, SystemClock, UsersDirectory } from "@/modules/roster/infrastructure/adapters";
import { RosterRegistrar } from "@/modules/roster/infrastructure/registrar";
import { SnapshotRosterStore } from "@/modules/roster/infrastructure/snapshot-roster.store";
import { ROSTER_CLOCK, ROSTER_DIRECTORY, ROSTER_EVENTS, ROSTER_HOLDERS, ROSTER_STORE } from "@/modules/roster/ports/roster.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: ROSTER_CONTROLLERS,
  providers: [
    { provide: ROSTER_STORE, useFactory: () => new SnapshotRosterStore() },
    { provide: ROSTER_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: ROSTER_HOLDERS, useFactory: (domain: DomainService) => new DomainHolders(domain), inject: [DomainService] },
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
