// ============================================================================
// IRIS — module du triage de masse et de l'évacuation (voir domain/triage.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DeathsService } from "@/modules/domain/deaths.service";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldHospitalsModule } from "@/modules/field-hospitals/field-hospitals.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { TriageService } from "@/modules/triage/application/triage.service";
import { TriageController } from "@/modules/triage/http/triage.controller";
import { AccountTriageEvents, DomainBodies, DomainTriageIncidents, StationBeds, SystemClock, UsersDirectory } from "@/modules/triage/infrastructure/adapters";
import { TriageRegistrar } from "@/modules/triage/infrastructure/registrar";
import { SnapshotTriageStore } from "@/modules/triage/infrastructure/snapshot-triage.store";
import { TRIAGE_BEDS, TRIAGE_BODIES, TRIAGE_CLOCK, TRIAGE_DIRECTORY, TRIAGE_EVENTS, TRIAGE_INCIDENTS, TRIAGE_STORE } from "@/modules/triage/ports/triage.ports";

@Module({
  imports: [IamModule, DomainModule, FieldHospitalsModule],
  controllers: [TriageController],
  providers: [
    { provide: TRIAGE_STORE, useFactory: () => new SnapshotTriageStore() },
    { provide: TRIAGE_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: TRIAGE_INCIDENTS, useFactory: (domain: DomainService) => new DomainTriageIncidents(domain), inject: [DomainService] },
    {
      provide: TRIAGE_BEDS,
      useFactory: (domain: DomainService, fields: FieldHospitalsService, users: UsersService) => new StationBeds(domain, fields, users),
      inject: [DomainService, FieldHospitalsService, UsersService],
    },
    { provide: TRIAGE_BODIES, useFactory: (deaths: DeathsService, domain: DomainService) => new DomainBodies(deaths, domain), inject: [DeathsService, DomainService] },
    {
      provide: TRIAGE_EVENTS,
      useFactory: (users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountTriageEvents(users, notices, rt),
      inject: [UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: TRIAGE_CLOCK, useClass: SystemClock },
    TriageService,
    TriageRegistrar,
  ],
  exports: [TriageService],
})
export class TriageModule {}
