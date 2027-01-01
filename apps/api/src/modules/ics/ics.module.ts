// ============================================================================
// IRIS — module des formulaires ICS (voir domain/ics.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { IcsService } from "@/modules/ics/application/ics.service";
import { IcsController } from "@/modules/ics/http/ics.controller";
import { DomainIncidents, RealtimeIcsEvents, SystemClock, UsersDirectory } from "@/modules/ics/infrastructure/adapters";
import { IcsIncidentRegistrar } from "@/modules/ics/infrastructure/incident-cascade.registrar";
import { SnapshotIcsStore } from "@/modules/ics/infrastructure/snapshot-ics.store";
import { ICS_CLOCK, ICS_DIRECTORY, ICS_EVENTS, ICS_INCIDENTS, ICS_STORE } from "@/modules/ics/ports/ics.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [IcsController],
  providers: [
    { provide: ICS_STORE, useFactory: () => new SnapshotIcsStore() },
    { provide: ICS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: ICS_INCIDENTS, useFactory: (domain: DomainService) => new DomainIncidents(domain), inject: [DomainService] },
    {
      provide: ICS_EVENTS,
      useFactory: (domain: DomainService, notices: NoticesService, rt?: RealtimeService) => new RealtimeIcsEvents(domain, notices, rt),
      inject: [DomainService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: ICS_CLOCK, useClass: SystemClock },
    IcsService,
    IcsIncidentRegistrar,
  ],
})
export class IcsModule {}
