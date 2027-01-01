// ============================================================================
// IRIS — module des familles : celles des abris, celles qu'on leur annonce,
// celles qui cherchent un proche (ADR 0051, 0092)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { ArrivalsService } from "@/modules/families/application/arrivals.service";
import { HouseholdsService } from "@/modules/families/application/households.service";
import { RelativesService } from "@/modules/families/application/relatives.service";
import { ArrivalsController } from "@/modules/families/http/arrivals.controller";
import { HouseholdsController } from "@/modules/families/http/households.controller";
import { RelativesController } from "@/modules/families/http/relatives.controller";
import { AccountFamiliesEvents, DomainRegisters, DomainShelters, SystemClock, UsersDirectory } from "@/modules/families/infrastructure/adapters";
import { FamiliesRegistrar } from "@/modules/families/infrastructure/registrar";
import { SnapshotArrivalsStore, SnapshotHouseholdsStore, SnapshotRequestsStore } from "@/modules/families/infrastructure/stores";
import { ARRIVALS_STORE, FAMILIES_CLOCK, FAMILIES_DIRECTORY, FAMILIES_EVENTS, FAMILY_SHELTERS, HOUSEHOLDS_STORE, REQUESTS_STORE, TRACE_REGISTERS } from "@/modules/families/ports/families.ports";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [HouseholdsController, ArrivalsController, RelativesController],
  providers: [
    { provide: HOUSEHOLDS_STORE, useFactory: () => new SnapshotHouseholdsStore() },
    { provide: REQUESTS_STORE, useFactory: () => new SnapshotRequestsStore() },
    { provide: ARRIVALS_STORE, useFactory: () => new SnapshotArrivalsStore() },
    { provide: FAMILY_SHELTERS, useFactory: (domain: DomainService) => new DomainShelters(domain), inject: [DomainService] },
    { provide: TRACE_REGISTERS, useFactory: (domain: DomainService) => new DomainRegisters(domain), inject: [DomainService] },
    { provide: FAMILIES_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    {
      provide: FAMILIES_EVENTS,
      useFactory: (users: UsersService, notices: NoticesService, rt?: RealtimeService) => new AccountFamiliesEvents(users, notices, rt),
      inject: [UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: FAMILIES_CLOCK, useClass: SystemClock },
    ArrivalsService,
    HouseholdsService,
    RelativesService,
    FamiliesRegistrar,
  ],
  exports: [ArrivalsService],
})
export class FamiliesModule {}
