// ============================================================================
// IRIS — la part du tri dans une opération qui se ferme (ADR 0061)
//
// On ne clôt pas une opération tant qu'un blessé attend sur place ou fait
// route, ni tant qu'un corps attend une morgue (ADR 0070) : c'est la seule chose
// qui empêche une clôture. Ensuite, ses points de
// tri ferment d'eux-mêmes.
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { ClosingService, type StandingEntry } from "@/modules/domain/closing.service";
import { TriageService } from "@/modules/triage/application/triage.service";

@Injectable()
export class TriageRegistrar implements OnModuleInit {
  constructor(
    private readonly triage: TriageService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.closing.register("le tri", {
      standing: (incidentId) => this.standing(incidentId),
      settle: (incidentId) => this.triage.closeIncident(incidentId),
      // Sans PC FAR, le PC opérationnel reprend le tri là où il en est (ADR 0063).
      retreat: { standing: (incidentId) => this.standing(incidentId).filter((e) => e.fate === "blocks").map((e) => ({ ...e, fate: "stays" })) },
    });
  }

  private standing(incidentId: string): StandingEntry[] {
    const { points, evacuating } = this.triage.pending(incidentId);
    return [
      ...points.flatMap(({ point, waiting, bodies }): StandingEntry[] => [
        ...(waiting > 0 ? [{ kind: "wounded", fate: "blocks", id: point.id, label: point.name, count: waiting } as const] : []),
        ...(bodies > 0 ? [{ kind: "body", fate: "blocks", id: point.id, label: point.name, count: bodies } as const] : []),
        ...(waiting + bodies === 0 ? [{ kind: "triage_point", fate: "ends", id: point.id, label: point.name } as const] : []),
      ]),
      ...(evacuating > 0 ? [{ kind: "evacuating", fate: "blocks", id: incidentId, label: "", count: evacuating } as const] : []),
    ];
  }
}
