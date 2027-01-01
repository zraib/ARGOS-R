// ============================================================================
// IRIS — module du briefing (voir domain/briefings.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { BriefingsService } from "@/modules/briefings/application/briefings.service";
import { BriefingsController } from "@/modules/briefings/http/briefings.controller";
import { AccountBriefingsDirectory, AccountBriefingsEvents, DomainBriefingsIncidents, SystemClock } from "@/modules/briefings/infrastructure/adapters";
import { SnapshotBriefingsStore } from "@/modules/briefings/infrastructure/snapshot-briefings.store";
import { BRIEFINGS_CLOCK, BRIEFINGS_DIRECTORY, BRIEFINGS_EVENTS, BRIEFINGS_INCIDENTS, BRIEFINGS_STORE } from "@/modules/briefings/ports/briefings.ports";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [BriefingsController],
  providers: [
    { provide: BRIEFINGS_STORE, useFactory: () => new SnapshotBriefingsStore() },
    { provide: BRIEFINGS_INCIDENTS, useFactory: (domain: DomainService) => new DomainBriefingsIncidents(domain), inject: [DomainService] },
    { provide: BRIEFINGS_DIRECTORY, useFactory: (users: UsersService) => new AccountBriefingsDirectory(users), inject: [UsersService] },
    {
      provide: BRIEFINGS_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountBriefingsEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: BRIEFINGS_CLOCK, useClass: SystemClock },
    BriefingsService,
  ],
})
export class BriefingsModule {}
