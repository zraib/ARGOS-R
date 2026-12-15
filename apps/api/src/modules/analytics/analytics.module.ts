// ============================================================================
// IRIS — module de l'analytique (voir domain/analytics.ts)
//
// Il lit trois registres sans en écrire aucun : le domaine, les missions et
// le triage. C'est lui qui dépend d'eux, jamais l'inverse.
// ============================================================================

import { Module } from "@nestjs/common";
import { AnalyticsService } from "@/modules/analytics/application/analytics.service";
import { AnalyticsController } from "@/modules/analytics/http/analytics.controller";
import { ModuleSources, SystemClock } from "@/modules/analytics/infrastructure/adapters";
import { ANALYTICS_CLOCK, ANALYTICS_SOURCES } from "@/modules/analytics/ports/analytics.ports";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionsModule } from "@/modules/missions/missions.module";
import { MissionService } from "@/modules/missions/application/mission.service";
import { TriageModule } from "@/modules/triage/triage.module";
import { TriageService } from "@/modules/triage/application/triage.service";

@Module({
  imports: [DomainModule, MissionsModule, TriageModule],
  controllers: [AnalyticsController],
  providers: [
    {
      provide: ANALYTICS_SOURCES,
      useFactory: (domain: DomainService, missions: MissionService, triage: TriageService) => new ModuleSources(domain, missions, triage),
      inject: [DomainService, MissionService, TriageService],
    },
    { provide: ANALYTICS_CLOCK, useClass: SystemClock },
    AnalyticsService,
  ],
  // Le Copilot lit les indicateurs pour répondre (ADR 0030).
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
