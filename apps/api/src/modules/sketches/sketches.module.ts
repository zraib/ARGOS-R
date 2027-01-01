// ============================================================================
// IRIS — module des croquis de la carte (voir domain/sketches.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { SketchesService } from "@/modules/sketches/application/sketches.service";
import { SketchesController } from "@/modules/sketches/http/sketches.controller";
import { AccountSketchDirectory, DomainSketchIncidents, LiveSketchEvents, SystemClock } from "@/modules/sketches/infrastructure/adapters";
import { SnapshotSketchesStore } from "@/modules/sketches/infrastructure/snapshot-sketches.store";
import { SKETCHES_STORE, SKETCH_CLOCK, SKETCH_DIRECTORY, SKETCH_EVENTS, SKETCH_INCIDENTS } from "@/modules/sketches/ports/sketches.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [SketchesController],
  providers: [
    { provide: SKETCHES_STORE, useFactory: () => new SnapshotSketchesStore() },
    { provide: SKETCH_INCIDENTS, useFactory: (domain: DomainService) => new DomainSketchIncidents(domain), inject: [DomainService] },
    { provide: SKETCH_DIRECTORY, useFactory: (users: UsersService) => new AccountSketchDirectory(users), inject: [UsersService] },
    { provide: SKETCH_EVENTS, useFactory: (rt?: RealtimeService) => new LiveSketchEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: SKETCH_CLOCK, useClass: SystemClock },
    SketchesService,
  ],
})
export class SketchesModule {}
