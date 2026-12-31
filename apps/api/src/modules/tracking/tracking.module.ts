import { Module } from "@nestjs/common";
import { TrackingService } from "@/modules/tracking/tracking.service";
import { TrackingController } from "@/modules/tracking/http/tracking.controller";
import { TRACKER_REGISTRY } from "@/modules/tracking/ports/tracker-registry.port";
import { InMemoryTrackerRepository } from "@/modules/tracking/infrastructure/in-memory-tracker.repository";
import { RegistryMeans, StationPeople } from "@/modules/tracking/infrastructure/adapters";
import { TrackingRegistrar } from "@/modules/tracking/infrastructure/registrar";
import { SHARING_PEOPLE, TRACKED_MEANS } from "@/modules/tracking/ports/tracked-means.port";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { RosterModule } from "@/modules/roster/roster.module";
import { Fmc920TcpServer } from "@/modules/tracking/infrastructure/fmc920.tcp-server";

// ============================================================================
// ARGOS — module de suivi des traceurs FMC920 (lot N-2)
//
// Le `useClass` est le SEUL endroit à changer pour passer du dépôt in-memory à
// une implémentation Drizzle/Postgres : ni le service, ni le contrôleur, ni
// l'écouteur TCP n'en sauront rien (ADR 0004).
// ============================================================================

@Module({
  imports: [IamModule, DomainModule, RosterModule],
  controllers: [TrackingController],
  providers: [
    TrackingService,
    { provide: TRACKER_REGISTRY, useClass: InMemoryTrackerRepository },
    { provide: TRACKED_MEANS, useFactory: (domain: DomainService, roster: RosterService) => new RegistryMeans(domain, roster), inject: [DomainService, RosterService] },
    { provide: SHARING_PEOPLE, useFactory: (users: UsersService, means: MeansViewService) => new StationPeople(users, means), inject: [UsersService, MeansViewService] },
    Fmc920TcpServer,
    TrackingRegistrar,
  ],
  exports: [TrackingService],
})
export class TrackingModule {}
