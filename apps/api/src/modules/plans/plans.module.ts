// ============================================================================
// IRIS — module du registre des plans (voir domain/plans.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { OrsecModule } from "@/modules/orsec/orsec.module";
import { OrsecService } from "@/modules/orsec/application/orsec.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { PlansService } from "@/modules/plans/application/plans.service";
import { PlansController } from "@/modules/plans/http/plans.controller";
import { AccountPlansEvents, DomainPlansIncidents, OrsecPlansJournal, SystemClock, UsersDirectory } from "@/modules/plans/infrastructure/adapters";
import { PlansRegistrar } from "@/modules/plans/infrastructure/registrar";
import { SnapshotPlansStore } from "@/modules/plans/infrastructure/snapshot-plans.store";
import { PLANS_CLOCK, PLANS_DIRECTORY, PLANS_EVENTS, PLANS_INCIDENTS, PLANS_JOURNAL, PLANS_STORE } from "@/modules/plans/ports/plans.ports";

@Module({
  imports: [IamModule, DomainModule, OrsecModule],
  controllers: [PlansController],
  providers: [
    { provide: PLANS_STORE, useFactory: () => new SnapshotPlansStore() },
    { provide: PLANS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    {
      provide: PLANS_INCIDENTS,
      useFactory: (domain: DomainService, visibility: VisibilityService) => new DomainPlansIncidents(domain, visibility),
      inject: [DomainService, VisibilityService],
    },
    {
      provide: PLANS_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountPlansEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: PLANS_JOURNAL, useFactory: (orsec: OrsecService) => new OrsecPlansJournal(orsec), inject: [OrsecService] },
    { provide: PLANS_CLOCK, useClass: SystemClock },
    PlansService,
    PlansRegistrar,
  ],
  exports: [PlansService],
})
export class PlansModule {}
