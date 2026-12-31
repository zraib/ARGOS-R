// ============================================================================
// IRIS — module des communiqués de presse (voir domain/releases.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { ReleasesService } from "@/modules/releases/application/releases.service";
import { ReleasesController } from "@/modules/releases/http/releases.controller";
import { AccountReleaseEvents, DomainReleaseIncidents, SystemClock, AccountReleaseDirectory } from "@/modules/releases/infrastructure/adapters";
import { SnapshotReleasesStore } from "@/modules/releases/infrastructure/snapshot-releases.store";
import { RELEASE_INCIDENTS, RELEASE_CLOCK, RELEASE_DIRECTORY, RELEASE_EVENTS, RELEASES_STORE } from "@/modules/releases/ports/releases.ports";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [ReleasesController],
  providers: [
    { provide: RELEASES_STORE, useFactory: () => new SnapshotReleasesStore() },
    { provide: RELEASE_INCIDENTS, useFactory: (domain: DomainService) => new DomainReleaseIncidents(domain), inject: [DomainService] },
    { provide: RELEASE_DIRECTORY, useFactory: (domain: DomainService, users: UsersService) => new AccountReleaseDirectory(domain, users), inject: [DomainService, UsersService] },
    {
      provide: RELEASE_EVENTS,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountReleaseEvents(domain, users, notices, rt),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: RELEASE_CLOCK, useClass: SystemClock },
    ReleasesService,
  ],
})
export class ReleasesModule {}
