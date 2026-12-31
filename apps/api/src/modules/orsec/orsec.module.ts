// ============================================================================
// IRIS — module du tableau ORSEC (voir domain/orsec.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { OrsecService } from "@/modules/orsec/application/orsec.service";
import { OrsecController } from "@/modules/orsec/http/orsec.controller";
import { RealtimeOrsecEvents, SystemClock, UsersDirectory } from "@/modules/orsec/infrastructure/adapters";
import { SnapshotOrsecStore } from "@/modules/orsec/infrastructure/snapshot-orsec.store";
import { ORSEC_CLOCK, ORSEC_DIRECTORY, ORSEC_EVENTS, ORSEC_STORE } from "@/modules/orsec/ports/orsec.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [OrsecController],
  providers: [
    { provide: ORSEC_STORE, useFactory: () => new SnapshotOrsecStore() },
    { provide: ORSEC_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: ORSEC_EVENTS, useFactory: (rt?: RealtimeService) => new RealtimeOrsecEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: ORSEC_CLOCK, useClass: SystemClock },
    OrsecService,
  ],
  // Le registre des plans inscrit ses déclenchements dans la main courante.
  exports: [OrsecService],
})
export class OrsecModule {}
