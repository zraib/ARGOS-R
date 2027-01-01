// ============================================================================
// IRIS — adaptateurs de l'analytique : les registres des autres modules
// ============================================================================

import { Injectable } from "@nestjs/common";
import type { OrderFact, TriageFact } from "@/modules/analytics/domain/delays";
import type { DomainFacts } from "@/modules/analytics/domain/indicators";
import type { OperationFact } from "@/modules/analytics/domain/review";
import type { AnalyticsClock, AnalyticsSources, SeesMeans } from "@/modules/analytics/ports/analytics.ports";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import { TriageService } from "@/modules/triage/application/triage.service";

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

  operations(): OperationFact[] {
    return this.domainService.analyticsFacts().incidents.map((i) => {
      const last = i.closure?.validated;
      return {
        id: i.id,
        title: i.titre,
        type: i.type,
        region: i.region,
        createdAt: i.createdAt,
        closedAt: i.closedAt,
        closed: i.st === "closed",
        casualties: i.casualties,
        ...(last?.note ? { lesson: { text: last.note, byName: last.byName } } : {}),
      };
    });
  }

  async orders(sees: SeesMeans): Promise<OrderFact[]> {
    const list = (await this.missions.list({ kind: "order" })).filter((m) => m.payload.kind !== "order" || sees("unit", m.payload.unitId));
    return list.map((m) => ({ incidentId: m.incidentId, issuedAt: m.issuedAt, acceptedAt: m.acceptedAt, milestones: m.milestones }));
  }

  triage(): TriageFact[] {
    return [...this.triageService.all()];
  }
}

@Injectable()
export class SystemClock implements AnalyticsClock {
  now(): Date {
    return new Date();
  }
}
