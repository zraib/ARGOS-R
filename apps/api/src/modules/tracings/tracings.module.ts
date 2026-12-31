// ============================================================================
// IRIS — module des périmètres, barrages et itinéraires (voir domain/tracings.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { TracingsService } from "@/modules/tracings/application/tracings.service";
import { TracingsController } from "@/modules/tracings/http/tracings.controller";
import { AccountTracingDirectory, AccountTracingEvents, DomainTracingIncidents, SystemClock } from "@/modules/tracings/infrastructure/adapters";
import { TracingsRegistrar } from "@/modules/tracings/infrastructure/registrar";
import { SnapshotTracingsStore } from "@/modules/tracings/infrastructure/snapshot-tracings.store";
import { TRACINGS_STORE, TRACING_CLOCK, TRACING_DIRECTORY, TRACING_EVENTS, TRACING_INCIDENTS } from "@/modules/tracings/ports/tracings.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [TracingsController],
  providers: [
    { provide: TRACINGS_STORE, useFactory: () => new SnapshotTracingsStore() },
    { provide: TRACING_INCIDENTS, useFactory: (domain: DomainService) => new DomainTracingIncidents(domain), inject: [DomainService] },
    { provide: TRACING_DIRECTORY, useFactory: (users: UsersService) => new AccountTracingDirectory(users), inject: [UsersService] },
    {
      provide: TRACING_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountTracingEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: TRACING_CLOCK, useClass: SystemClock },
    TracingsService,
    TracingsRegistrar,
  ],
  // Les convois suivent un itinéraire tracé (ADR 0073).
  exports: [TracingsService],
})
export class TracingsModule {}
