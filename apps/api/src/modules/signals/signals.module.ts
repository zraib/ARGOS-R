// ============================================================================
// IRIS — module des signalements (voir domain/signals.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DeclarationService } from "@/modules/domain/declaration.service";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IncidentTypesService } from "@/modules/domain/incident-types.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { SignalsService } from "@/modules/signals/application/signals.service";
import { SignalsController } from "@/modules/signals/http/signals.controller";
import { AccountSignalsEvents, DomainSignalIncidents, SystemClock, UsersDirectory } from "@/modules/signals/infrastructure/adapters";
import { SnapshotSignalsStore } from "@/modules/signals/infrastructure/snapshot-signals.store";
import { SIGNAL_INCIDENTS, SIGNALS_CLOCK, SIGNALS_DIRECTORY, SIGNALS_EVENTS, SIGNALS_STORE } from "@/modules/signals/ports/signals.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [SignalsController],
  providers: [
    { provide: SIGNALS_STORE, useFactory: () => new SnapshotSignalsStore() },
    {
      provide: SIGNAL_INCIDENTS,
      useFactory: (domain: DomainService, declaration: DeclarationService, types: IncidentTypesService, visibility: VisibilityService) =>
        new DomainSignalIncidents(domain, declaration, types, visibility),
      inject: [DomainService, DeclarationService, IncidentTypesService, VisibilityService],
    },
    { provide: SIGNALS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    {
      provide: SIGNALS_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountSignalsEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: SIGNALS_CLOCK, useClass: SystemClock },
    SignalsService,
  ],
})
export class SignalsModule {}
