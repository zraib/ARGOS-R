// ============================================================================
// IRIS — module des mouvements de transport (voir domain/movement.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { EngagementsService } from "@/modules/engagements/application/engagements.service";
import { EngagementsModule } from "@/modules/engagements/engagements.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { RosterModule } from "@/modules/roster/roster.module";
import { TracingsService } from "@/modules/tracings/application/tracings.service";
import { TracingsModule } from "@/modules/tracings/tracings.module";
import { TrackingModule } from "@/modules/tracking/tracking.module";
import { TrackingService } from "@/modules/tracking/tracking.service";
import { TransportService } from "@/modules/transport/application/transport.service";
import { TransportController } from "@/modules/transport/http/transport.controller";
import { TransportReaders } from "@/modules/transport/http/readers";
import {
  DomainIncidents,
  EngagedStock,
  RealtimeTransportEvents,
  RegistryTrackers,
  RosterFleet,
  SystemClock,
  TracedRoads,
  UsersDirectory,
} from "@/modules/transport/infrastructure/adapters";
import { TransportRegistrar } from "@/modules/transport/infrastructure/registrar";
import { SnapshotTransportStore } from "@/modules/transport/infrastructure/snapshot-transport.store";
import {
  TRANSPORT_CLOCK,
  TRANSPORT_DIRECTORY,
  TRANSPORT_EVENTS,
  TRANSPORT_FLEET,
  TRANSPORT_INCIDENTS,
  TRANSPORT_ROADS,
  TRANSPORT_STOCK,
  TRANSPORT_STORE,
  TRANSPORT_TRACKERS,
} from "@/modules/transport/ports/transport.ports";

@Module({
  imports: [IamModule, DomainModule, RosterModule, TracingsModule, TrackingModule, EngagementsModule],
  controllers: [TransportController],
  providers: [
    { provide: TRANSPORT_STORE, useFactory: () => new SnapshotTransportStore() },
    { provide: TRANSPORT_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: TRANSPORT_INCIDENTS, useFactory: (domain: DomainService) => new DomainIncidents(domain), inject: [DomainService] },
    { provide: TRANSPORT_FLEET, useFactory: (roster: RosterService) => new RosterFleet(roster), inject: [RosterService] },
    { provide: TRANSPORT_TRACKERS, useFactory: (tracking: TrackingService) => new RegistryTrackers(tracking), inject: [TrackingService] },
    { provide: TRANSPORT_ROADS, useFactory: (tracings: TracingsService) => new TracedRoads(tracings), inject: [TracingsService] },
    { provide: TRANSPORT_STOCK, useFactory: (engagements: EngagementsService) => new EngagedStock(engagements), inject: [EngagementsService] },
    {
      provide: TRANSPORT_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new RealtimeTransportEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: TRANSPORT_CLOCK, useClass: SystemClock },
    TransportReaders,
    TransportService,
    TransportRegistrar,
  ],
  // Le Copilot lit les mouvements des incidents visibles pour répondre (ADR 0030) ; la file des demandes répond par un convoi (ADR 0094).
  exports: [TransportService, TransportReaders],
})
export class TransportModule {}
