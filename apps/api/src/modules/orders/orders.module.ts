// ============================================================================
// ARGOS — module « bons de travail » : RACINE DE COMPOSITION
//
// C'est le SEUL endroit du module qui connaît à la fois les abstractions et
// leurs implémentations. Tout le reste du code ne manipule que des ports.
// Le choix mémoire / PostgreSQL se fait ici, à la lecture de `DB_DRIVER` :
// changer de base de données ne modifie ni le service, ni le domaine, ni le
// contrôleur — c'est exactement ce que garantit l'inversion des dépendances.
//
// Le module lit les unités et les incidents du domaine et les comptes de l'IAM ;
// aucun autre module ne l'importe : c'est lui qui s'inscrit à la clôture des
// opérations (`registrar.ts`).
// ============================================================================

import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { demoDataEnabled } from "@/common/demo-data";
import { DRIZZLE } from "@/db/database.module";
import type { Db } from "@/db/client";
import type { DbDriver } from "@/config/configuration";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { OrderService } from "@/modules/orders/application/order.service";
import { OrdersController } from "@/modules/orders/http/orders.controller";
import { ORDER_REPOSITORY, type OrderRepository } from "@/modules/orders/ports/order-repository.port";
import { CLOCK } from "@/modules/orders/ports/clock.port";
import { ORDER_ID_GENERATOR } from "@/modules/orders/ports/order-id.port";
import { ORDER_EVENT_PUBLISHER } from "@/modules/orders/ports/order-events.port";
import { ORDER_UNITS } from "@/modules/orders/ports/order-units.port";
import { InMemoryOrderRepository } from "@/modules/orders/infrastructure/in-memory-order.repository";
import { DrizzleOrderRepository } from "@/modules/orders/infrastructure/drizzle-order.repository";
import { SystemClock } from "@/modules/orders/infrastructure/system-clock";
import { SequentialOrderIdGenerator } from "@/modules/orders/infrastructure/sequential-order-id.generator";
import { AccountOrderEvents, DomainOrderUnits } from "@/modules/orders/infrastructure/adapters";
import { OrdersRegistrar } from "@/modules/orders/infrastructure/registrar";

@Module({
  imports: [DomainModule, IamModule],
  controllers: [OrdersController],
  providers: [
    OrderService,
    {
      // Port de persistance → adaptateur choisi au démarrage.
      provide: ORDER_REPOSITORY,
      inject: [ConfigService, DRIZZLE],
      useFactory: async (config: ConfigService, db: Db | null): Promise<OrderRepository> => {
        if (config.get<DbDriver>("dbDriver") !== "postgres" || !db) return new InMemoryOrderRepository();
        const repo = new DrizzleOrderRepository(db);
        await repo.syncDemo(demoDataEnabled());
        return repo;
      },
    },
    { provide: CLOCK, useClass: SystemClock },
    { provide: ORDER_ID_GENERATOR, useClass: SequentialOrderIdGenerator },
    { provide: ORDER_UNITS, useFactory: (domain: DomainService) => new DomainOrderUnits(domain), inject: [DomainService] },
    {
      provide: ORDER_EVENT_PUBLISHER,
      useFactory: (domain: DomainService, users: UsersService, notices: NoticesService, realtime?: RealtimeService) => new AccountOrderEvents(domain, users, notices, realtime),
      inject: [DomainService, UsersService, NoticesService, { token: RealtimeService, optional: true }],
    },
    OrdersRegistrar,
  ],
  // Le relevé des dommages y ouvre les travaux qu'il appelle.
  exports: [OrderService],
})
export class OrdersModule {}
