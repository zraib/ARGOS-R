// ============================================================================
// IRIS — module des points d'opération (voir domain/points.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { PointsService } from "@/modules/points/application/points.service";
import { PointsController } from "@/modules/points/http/points.controller";
import { AccountPointsEvents, DomainPointIncidents, SystemClock, UsersDirectory } from "@/modules/points/infrastructure/adapters";
import { SnapshotPointsStore } from "@/modules/points/infrastructure/snapshot-points.store";
import { POINT_INCIDENTS, POINTS_CLOCK, POINTS_DIRECTORY, POINTS_EVENTS, POINTS_STORE } from "@/modules/points/ports/points.ports";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [PointsController],
  providers: [
    { provide: POINTS_STORE, useFactory: () => new SnapshotPointsStore() },
    { provide: POINT_INCIDENTS, useFactory: (domain: DomainService) => new DomainPointIncidents(domain), inject: [DomainService] },
    { provide: POINTS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    {
      provide: POINTS_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountPointsEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: POINTS_CLOCK, useClass: SystemClock },
    PointsService,
  ],
})
export class PointsModule {}
