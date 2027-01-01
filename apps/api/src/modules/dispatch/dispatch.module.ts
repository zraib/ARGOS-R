// ============================================================================
// IRIS — module de la file du répartiteur (voir domain/needs.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { FieldStockModule } from "@/modules/field-stock/field-stock.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import { MissionsModule } from "@/modules/missions/missions.module";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { TransportService } from "@/modules/transport/application/transport.service";
import { TransportModule } from "@/modules/transport/transport.module";
import { DispatchService } from "@/modules/dispatch/application/dispatch.service";
import { DispatchController } from "@/modules/dispatch/http/dispatch.controller";
import { DispatchReaders } from "@/modules/dispatch/http/readers";
import { RequestsController } from "@/modules/dispatch/http/requests.controller";
import {
  AccountDispatchNotices,
  DomainIncidents,
  DomainUnits,
  MissionOrders,
  RealtimeDispatchEvents,
  SystemClock,
  TransportConvoys,
  UsersDirectory,
} from "@/modules/dispatch/infrastructure/adapters";
import { DispatchRegistrar } from "@/modules/dispatch/infrastructure/registrar";
import { SnapshotDispatchStore } from "@/modules/dispatch/infrastructure/snapshot-dispatch.store";
import {
  DISPATCH_CLOCK,
  DISPATCH_CONVOYS,
  DISPATCH_DIRECTORY,
  DISPATCH_EVENTS,
  DISPATCH_INCIDENTS,
  DISPATCH_NOTICES,
  DISPATCH_ORDERS,
  DISPATCH_STORE,
  DISPATCH_UNITS,
} from "@/modules/dispatch/ports/dispatch.ports";

@Module({
  imports: [IamModule, DomainModule, FieldStockModule, MissionsModule, TransportModule],
  controllers: [DispatchController, RequestsController],
  providers: [
    { provide: DISPATCH_STORE, useFactory: () => new SnapshotDispatchStore() },
    { provide: DISPATCH_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: DISPATCH_INCIDENTS, useFactory: (domain: DomainService) => new DomainIncidents(domain), inject: [DomainService] },
    { provide: DISPATCH_UNITS, useFactory: (domain: DomainService) => new DomainUnits(domain), inject: [DomainService] },
    { provide: DISPATCH_ORDERS, useFactory: (missions: MissionService) => new MissionOrders(missions), inject: [MissionService] },
    { provide: DISPATCH_CONVOYS, useFactory: (transport: TransportService) => new TransportConvoys(transport), inject: [TransportService] },
    {
      provide: DISPATCH_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeDispatchEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    {
      provide: DISPATCH_NOTICES,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService) => new AccountDispatchNotices(domain, users, notices),
      inject: [DomainService, UsersService, NoticesService],
    },
    { provide: DISPATCH_CLOCK, useClass: SystemClock },
    DispatchReaders,
    DispatchService,
    DispatchRegistrar,
  ],
})
export class DispatchModule {}
