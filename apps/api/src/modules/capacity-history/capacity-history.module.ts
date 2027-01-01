// ============================================================================
// IRIS — module des relevés de capacité (voir domain/readings.ts et ADR 0037)
// ============================================================================

import { Module } from "@nestjs/common";
import { CapacityHistoryService } from "@/modules/capacity-history/application/capacity-history.service";
import { CapacityHistoryController } from "@/modules/capacity-history/http/capacity-history.controller";
import { RegisterSources, SystemReadingsClock } from "@/modules/capacity-history/infrastructure/adapters";
import { CapacityHistoryRegistrar } from "@/modules/capacity-history/infrastructure/registrar";
import { SnapshotReadingsStore } from "@/modules/capacity-history/infrastructure/snapshot-readings.store";
import { CAPACITY_SOURCES, READINGS_CLOCK, READINGS_STORE } from "@/modules/capacity-history/ports/capacity-history.ports";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldHospitalsModule } from "@/modules/field-hospitals/field-hospitals.module";
import { RosterService } from "@/modules/roster/application/roster.service";
import { RosterModule } from "@/modules/roster/roster.module";

@Module({
  imports: [DomainModule, FieldHospitalsModule, RosterModule],
  controllers: [CapacityHistoryController],
  providers: [
    { provide: READINGS_STORE, useFactory: () => new SnapshotReadingsStore() },
    {
      provide: CAPACITY_SOURCES,
      useFactory: (domain: DomainService, fields: FieldHospitalsService, roster: RosterService) => new RegisterSources(domain, fields, roster),
      inject: [DomainService, FieldHospitalsService, RosterService],
    },
    { provide: READINGS_CLOCK, useClass: SystemReadingsClock },
    CapacityHistoryService,
    CapacityHistoryRegistrar,
  ],
  exports: [CapacityHistoryService],
})
export class CapacityHistoryModule {}
