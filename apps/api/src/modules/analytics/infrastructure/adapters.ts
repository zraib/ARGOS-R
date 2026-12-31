// ============================================================================
// IRIS — adaptateurs de l'analytique : les registres des autres modules
// ============================================================================

import { Injectable } from "@nestjs/common";
import type { DomainFacts, OrderFact, TriageFact } from "@/modules/analytics/domain/analytics";
import type { AnalyticsClock, AnalyticsSources, SeesMeans } from "@/modules/analytics/ports/analytics.ports";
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

  domain(sees: SeesMeans): DomainFacts {
    const all = this.domainService.analyticsFacts();
    return {
      incidents: all.incidents,
      units: all.units.filter((u) => sees("unit", u.id)),
      hospitals: all.hospitals.filter((h) => sees("hospital", h.id)),
      equipment: all.equipment.filter((e) => sees("unit", e.unitId)),
    };
  }

  async orders(sees: SeesMeans): Promise<OrderFact[]> {
    const list = (await this.missions.list({ kind: "order" })).filter((m) => m.payload.kind !== "order" || sees("unit", m.payload.unitId));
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
