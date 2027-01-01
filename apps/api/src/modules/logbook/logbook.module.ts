// ============================================================================
// IRIS — module de la main courante (voir domain/logbook.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { LogbookService } from "@/modules/logbook/application/logbook.service";
import { LogbookController } from "@/modules/logbook/http/logbook.controller";
import { AccountLogbookDirectory, DomainLogbookIncidents, LiveLogbookEvents, SystemClock } from "@/modules/logbook/infrastructure/adapters";
import { SnapshotLogbookStore } from "@/modules/logbook/infrastructure/snapshot-logbook.store";
import { LOGBOOK_STORE, LOGBOOK_CLOCK, LOGBOOK_DIRECTORY, LOGBOOK_EVENTS, LOGBOOK_INCIDENTS } from "@/modules/logbook/ports/logbook.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [LogbookController],
  providers: [
    { provide: LOGBOOK_STORE, useFactory: () => new SnapshotLogbookStore() },
    { provide: LOGBOOK_INCIDENTS, useFactory: (domain: DomainService) => new DomainLogbookIncidents(domain), inject: [DomainService] },
    { provide: LOGBOOK_DIRECTORY, useFactory: (users: UsersService) => new AccountLogbookDirectory(users), inject: [UsersService] },
    { provide: LOGBOOK_EVENTS, useFactory: (rt?: RealtimeService) => new LiveLogbookEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: LOGBOOK_CLOCK, useClass: SystemClock },
    LogbookService,
  ],
})
export class LogbookModule {}
