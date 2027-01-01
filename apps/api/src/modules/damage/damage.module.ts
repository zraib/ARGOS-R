// ============================================================================
// IRIS — module du relevé des dommages (voir domain/damage.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { ArrivalsService } from "@/modules/families/application/arrivals.service";
import { FamiliesModule } from "@/modules/families/families.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { OrderService } from "@/modules/orders/application/order.service";
import { OrdersModule } from "@/modules/orders/orders.module";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { DamageService } from "@/modules/damage/application/damage.service";
import { DamageController } from "@/modules/damage/http/damage.controller";
import { DomainDamageIncidents, OrderDamageWorks, RealtimeDamageEvents, SystemClock, UsersDirectory } from "@/modules/damage/infrastructure/adapters";
import { DamageRegistrar } from "@/modules/damage/infrastructure/registrar";
import { SnapshotDamageStore } from "@/modules/damage/infrastructure/snapshot-damage.store";
import { DAMAGE_CLOCK, DAMAGE_DIRECTORY, DAMAGE_EVENTS, DAMAGE_HOUSING, DAMAGE_INCIDENTS, DAMAGE_STORE, DAMAGE_WORKS } from "@/modules/damage/ports/damage.ports";

@Module({
  imports: [IamModule, DomainModule, FamiliesModule, OrdersModule],
  controllers: [DamageController],
  providers: [
    { provide: DAMAGE_STORE, useFactory: () => new SnapshotDamageStore() },
    { provide: DAMAGE_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: DAMAGE_INCIDENTS, useFactory: (domain: DomainService) => new DomainDamageIncidents(domain), inject: [DomainService] },
    { provide: DAMAGE_HOUSING, useExisting: ArrivalsService },
    { provide: DAMAGE_WORKS, useFactory: (orders: OrderService) => new OrderDamageWorks(orders), inject: [OrderService] },
    { provide: DAMAGE_EVENTS, useFactory: (rt?: RealtimeService) => new RealtimeDamageEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: DAMAGE_CLOCK, useClass: SystemClock },
    DamageService,
    DamageRegistrar,
  ],
})
export class DamageModule {}
