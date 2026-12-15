// ============================================================================
// IRIS — adaptateurs de l'analytique : les registres des autres modules
// ============================================================================

import { Injectable } from "@nestjs/common";
import type { DomainFacts, OrderFact, TriageFact } from "@/modules/analytics/domain/analytics";
import type { AnalyticsClock, AnalyticsSources } from "@/modules/analytics/ports/analytics.ports";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import { TriageService } from "@/modules/triage/application/triage.service";

/** Lecture seule : l'analytique ne demande aucun droit d'écriture au triage. */
const READ_ONLY = { canRecord: false, canUpdate: false, canDelete: false };

export class ModuleSources implements AnalyticsSources {
  constructor(
    private readonly domainService: DomainService,
    private readonly missions: MissionService,
    private readonly triageService: TriageService,
  ) {}

  domain(): DomainFacts {
    return this.domainService.analyticsFacts();
  }

  async orders(): Promise<OrderFact[]> {
    const list = await this.missions.list({ kind: "order" });
    return list.map((m) => ({ issuedAt: m.issuedAt, acceptedAt: m.acceptedAt, milestones: m.milestones }));
  }

  triage(): TriageFact[] {
    return this.triageService.view(READ_ONLY).victims;
  }
}

@Injectable()
export class SystemClock implements AnalyticsClock {
  now(): Date {
    return new Date();
  }
}
