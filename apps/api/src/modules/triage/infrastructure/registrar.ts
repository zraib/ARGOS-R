// ============================================================================
// IRIS — la part du tri dans une opération qui se ferme (ADR 0061)
//
// On ne clôt pas une opération tant qu'un blessé attend sur place ou fait
// route : c'est la seule chose qui empêche une clôture. Ensuite, ses points de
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
    });
  }

  private standing(incidentId: string): StandingEntry[] {
    const { points, evacuating } = this.triage.pending(incidentId);
    return [
      ...points.map(({ point, waiting }): StandingEntry =>
        waiting > 0
          ? { kind: "wounded", fate: "blocks", id: point.id, label: point.name, count: waiting }
          : { kind: "triage_point", fate: "ends", id: point.id, label: point.name },
      ),
      ...(evacuating > 0 ? [{ kind: "evacuating", fate: "blocks", id: incidentId, label: "", count: evacuating } as const] : []),
    ];
  }
}
