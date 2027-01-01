// ============================================================================
// IRIS — module du registre des engagements et des recherches du personnel et des moyens
// (voir domain/engagements.ts et ADR 0032)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { InventoryService } from "@/modules/inventory/application/inventory.service";
import { InventoryModule } from "@/modules/inventory/inventory.module";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { RosterModule } from "@/modules/roster/roster.module";
import { EngagementsService } from "@/modules/engagements/application/engagements.service";
import { DirectoryController, EngagementsController } from "@/modules/engagements/http/engagements.controller";
import {
  DomainIncidents,
  ParkStock,
  RealtimeEngagementsEvents,
  RosterCards,
  SystemClock,
  UsersDirectory,
} from "@/modules/engagements/infrastructure/adapters";
import { EngagementsRegistrar } from "@/modules/engagements/infrastructure/registrar";
import { SnapshotEngagementsStore } from "@/modules/engagements/infrastructure/snapshot-engagements.store";
import { EngagementsReaders } from "@/modules/engagements/http/readers";
import {
  ENGAGEMENTS_CLOCK,
  ENGAGEMENTS_DIRECTORY,
  ENGAGEMENTS_EVENTS,
  ENGAGEMENTS_STORE,
  ENGAGEMENT_CARDS,
  ENGAGEMENT_INCIDENTS,
  ENGAGEMENT_STOCK,
} from "@/modules/engagements/ports/engagements.ports";

@Module({
  imports: [IamModule, DomainModule, RosterModule, InventoryModule],
  controllers: [DirectoryController, EngagementsController],
  providers: [
    { provide: ENGAGEMENTS_STORE, useFactory: () => new SnapshotEngagementsStore() },
    { provide: ENGAGEMENTS_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: ENGAGEMENT_CARDS, useFactory: (roster: RosterService) => new RosterCards(roster), inject: [RosterService] },
    {
      provide: ENGAGEMENT_STOCK,
      useFactory: (domain: DomainService, inventory: InventoryService) => new ParkStock(domain, inventory),
      inject: [DomainService, InventoryService],
    },
    { provide: ENGAGEMENT_INCIDENTS, useFactory: (domain: DomainService) => new DomainIncidents(domain), inject: [DomainService] },
    {
      provide: ENGAGEMENTS_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeEngagementsEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    { provide: ENGAGEMENTS_CLOCK, useClass: SystemClock },
    EngagementsReaders,
    EngagementsService,
    EngagementsRegistrar,
  ],
  // Un convoi prend son chargement dans les parcs (ADR 0094).
  exports: [EngagementsService, EngagementsReaders],
})
export class EngagementsModule {}
