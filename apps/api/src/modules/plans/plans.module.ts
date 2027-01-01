// ============================================================================
// IRIS — module du registre des plans (voir domain/plans.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { OrsecModule } from "@/modules/orsec/orsec.module";
import { OrsecService } from "@/modules/orsec/application/orsec.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { PlansService } from "@/modules/plans/application/plans.service";
import { PlansController } from "@/modules/plans/http/plans.controller";
import { OrsecPlansJournal, RealtimePlansEvents, SystemClock, UsersDirectory } from "@/modules/plans/infrastructure/adapters";
import { SnapshotPlansStore } from "@/modules/plans/infrastructure/snapshot-plans.store";
import { PLANS_CLOCK, PLANS_DIRECTORY, PLANS_EVENTS, PLANS_JOURNAL, PLANS_STORE } from "@/modules/plans/ports/plans.ports";

@Module({
  imports: [IamModule, OrsecModule],
  controllers: [PlansController],
  providers: [
    { provide: PLANS_STORE, useFactory: () => new SnapshotPlansStore() },
    { provide: PLANS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: PLANS_EVENTS, useFactory: (rt?: RealtimeService) => new RealtimePlansEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: PLANS_JOURNAL, useFactory: (orsec: OrsecService) => new OrsecPlansJournal(orsec), inject: [OrsecService] },
    { provide: PLANS_CLOCK, useClass: SystemClock },
    PlansService,
  ],
  exports: [PlansService],
})
export class PlansModule {}
