import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ClosingService, type StandingEntry } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { TrackingService } from "@/modules/tracking/tracking.service";
import type { Side } from "@/shared/sides";

// ============================================================================
// IRIS — les traceurs dans une opération qui se ferme (ADR 0061 et 0067)
//
// Un traceur rattaché à une opération s'en détache quand elle se ferme, est
// supprimée, ou, pour les moyens militaires, quand le PC FAR se retire. Il reste
// en service : le boîtier est toujours sur son véhicule.
// ============================================================================

@Injectable()
export class TrackingRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Tracking");

  constructor(
    private readonly tracking: TrackingService,
    private readonly closing: ClosingService,
    private readonly domain: DomainService,
  ) {}

  onModuleInit(): void {
    const detach = async (incidentId: string, side?: Side) => {
      const n = await this.tracking.detachIncident(incidentId, side);
      if (n) this.logger.log(`${incidentId} : ${n} traceur(s) détaché(s).`);
    };
    this.closing.register("les traceurs", {
      standing: (incidentId) => this.lines(incidentId),
      settle: (incidentId) => detach(incidentId),
      retreat: {
        standing: (incidentId) => this.lines(incidentId, "military"),
        settle: (incidentId) => detach(incidentId, "military"),
      },
    });
    this.domain.registerIncidentCascade((incidentId) => detach(incidentId));
  }

  private async lines(incidentId: string, side?: Side): Promise<StandingEntry[]> {
    return (await this.tracking.attachedTo(incidentId, side)).map((t) => ({
      kind: "tracker",
      fate: "ends",
      id: t.id,
      label: t.label,
      militaryOnly: t.side === "military",
    }));
  }
}
