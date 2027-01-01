// ============================================================================
// IRIS — module de l'anticipation (voir domain/hazards.ts et ADR 0083)
// ============================================================================

import { Module } from "@nestjs/common";
import { AnticipationService } from "@/modules/anticipation/application/anticipation.service";
import { AnticipationController } from "@/modules/anticipation/http/anticipation.controller";
import { AccountVigilAlerts, HistoryReadings, PROVINCES, SnapshotVigilStore, StationRegisters, StationTerritory, SystemVigilClock } from "@/modules/anticipation/infrastructure/adapters";
import { StationHazardFeeds } from "@/modules/anticipation/infrastructure/hazard-feeds";
import { ProvinceWeatherFeed } from "@/modules/anticipation/infrastructure/province-weather";
import { VigilRegistrar } from "@/modules/anticipation/infrastructure/registrar";
import { CAPACITY_READINGS, HAZARD_FEEDS, REGISTERS, TERRITORY, VIGIL_ALERTS, VIGIL_CLOCK, VIGIL_STORE } from "@/modules/anticipation/ports/anticipation.ports";
import { CapacityHistoryService } from "@/modules/capacity-history/application/capacity-history.service";
import { CapacityHistoryModule } from "@/modules/capacity-history/capacity-history.module";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { FloodService } from "@/modules/domain/flood.service";
import { SeismicService } from "@/modules/domain/seismic.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { PlansService } from "@/modules/plans/application/plans.service";
import { PlansModule } from "@/modules/plans/plans.module";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [DomainModule, IamModule, PlansModule, CapacityHistoryModule],
  controllers: [AnticipationController],
  providers: [
    {
      provide: HAZARD_FEEDS,
      useFactory: (floods: FloodService, seismic: SeismicService) => new StationHazardFeeds(new ProvinceWeatherFeed(PROVINCES), floods, seismic),
      inject: [FloodService, SeismicService],
    },
    { provide: TERRITORY, useClass: StationTerritory },
    { provide: REGISTERS, useFactory: (domain: DomainService, plans: PlansService) => new StationRegisters(domain, plans), inject: [DomainService, PlansService] },
    { provide: CAPACITY_READINGS, useFactory: (history: CapacityHistoryService) => new HistoryReadings(history), inject: [CapacityHistoryService] },
    { provide: VIGIL_STORE, useClass: SnapshotVigilStore },
    {
      provide: VIGIL_ALERTS,
      useFactory: (users: UsersService, notices: NoticesService, realtime: RealtimeService) => new AccountVigilAlerts(users, notices, realtime),
      inject: [UsersService, NoticesService, RealtimeService],
    },
    { provide: VIGIL_CLOCK, useClass: SystemVigilClock },
    AnticipationService,
    VigilRegistrar,
  ],
  exports: [AnticipationService],
})
export class AnticipationModule {}
