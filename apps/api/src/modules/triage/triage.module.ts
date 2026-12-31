// ============================================================================
// IRIS — module du triage de masse (voir domain/triage.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { TriageService } from "@/modules/triage/application/triage.service";
import { TriageController } from "@/modules/triage/http/triage.controller";
import { RealtimeTriageEvents, SystemClock, UsersDirectory } from "@/modules/triage/infrastructure/adapters";
import { SnapshotTriageStore } from "@/modules/triage/infrastructure/snapshot-triage.store";
import { TRIAGE_CLOCK, TRIAGE_DIRECTORY, TRIAGE_EVENTS, TRIAGE_STORE } from "@/modules/triage/ports/triage.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [TriageController],
  providers: [
    { provide: TRIAGE_STORE, useFactory: () => new SnapshotTriageStore() },
    { provide: TRIAGE_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: TRIAGE_EVENTS, useFactory: (rt?: RealtimeService) => new RealtimeTriageEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: TRIAGE_CLOCK, useClass: SystemClock },
    TriageService,
  ],
  exports: [TriageService],
})
export class TriageModule {}
