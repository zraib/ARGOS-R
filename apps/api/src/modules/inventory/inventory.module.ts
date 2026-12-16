// ============================================================================
// IRIS — module du journal des mouvements de stock (voir domain/movements.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { InventoryService } from "@/modules/inventory/application/inventory.service";
import { InventoryController } from "@/modules/inventory/http/inventory.controller";
import {
  DomainIncidents,
  DomainParks,
  RealtimeInventoryEvents,
  SystemClock,
  UsersDirectory,
} from "@/modules/inventory/infrastructure/adapters";
import { InventoryRegistrar } from "@/modules/inventory/infrastructure/registrar";
import { SnapshotInventoryStore } from "@/modules/inventory/infrastructure/snapshot-inventory.store";
import {
  INVENTORY_CLOCK,
  INVENTORY_DIRECTORY,
  INVENTORY_EVENTS,
  INVENTORY_INCIDENTS,
  INVENTORY_PARKS,
  INVENTORY_STORE,
} from "@/modules/inventory/ports/inventory.ports";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [InventoryController],
  providers: [
    { provide: INVENTORY_STORE, useFactory: () => new SnapshotInventoryStore() },
    { provide: INVENTORY_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: INVENTORY_PARKS, useFactory: (domain: DomainService) => new DomainParks(domain), inject: [DomainService] },
    { provide: INVENTORY_INCIDENTS, useFactory: (domain: DomainService) => new DomainIncidents(domain), inject: [DomainService] },
    {
      provide: INVENTORY_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeInventoryEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    { provide: INVENTORY_CLOCK, useClass: SystemClock },
    InventoryService,
    InventoryRegistrar,
  ],
  exports: [InventoryService],
})
export class InventoryModule {}
