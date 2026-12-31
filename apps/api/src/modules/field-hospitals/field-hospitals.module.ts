// ============================================================================
// IRIS — module des hôpitaux de campagne (voir domain/field-hospital.ts)
// ============================================================================
import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansNotices } from "@/modules/domain/means-notices";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldHospitalsController } from "@/modules/field-hospitals/http/field-hospitals.controller";
import { DomainParents, RealtimeFieldEvents, SystemClock, UsersDirectory } from "@/modules/field-hospitals/infrastructure/adapters";
import { FieldHospitalsRegistrar } from "@/modules/field-hospitals/infrastructure/registrar";
import { SnapshotFieldStore } from "@/modules/field-hospitals/infrastructure/snapshot-field.store";
import { FIELD_CLOCK, FIELD_DIRECTORY, FIELD_EVENTS, FIELD_PARENTS, FIELD_STORE } from "@/modules/field-hospitals/ports/field-hospitals.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [FieldHospitalsController],
  providers: [
    { provide: FIELD_STORE, useFactory: () => new SnapshotFieldStore() },
    { provide: FIELD_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: FIELD_PARENTS, useFactory: (domain: DomainService) => new DomainParents(domain), inject: [DomainService] },
    {
      provide: FIELD_EVENTS,
      useFactory: (notices: MeansNotices, rt?: RealtimeService) => new RealtimeFieldEvents(notices, rt),
      inject: [MeansNotices, { token: RealtimeService, optional: true }],
    },
    { provide: FIELD_CLOCK, useClass: SystemClock },
    FieldHospitalsService,
    FieldHospitalsRegistrar,
  ],
  exports: [FieldHospitalsService],
})
export class FieldHospitalsModule {}
