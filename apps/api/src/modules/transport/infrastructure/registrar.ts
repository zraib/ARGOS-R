// ============================================================================
// IRIS — les mouvements de transport suivent leurs incidents
//
// Le domaine ne connaît pas les mouvements : c'est ce module, qui dépend de
// lui, qui s'inscrit à ses points d'accroche au démarrage :
// - un incident supprimé emporte ses mouvements ;
// - un incident de démonstration pour lequel des opérateurs ont inscrit ou
//   suivi des mouvements n'est pas retiré quand `SEED_DEMO_DATA=off` ;
// - un incident clos annule ce qui n'est pas parti, et laisse arriver ce qui
//   roule (ADR 0061).
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { CLOSED_REASON, ClosingService } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { TransportService } from "@/modules/transport/application/transport.service";

@Injectable()
export class TransportRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Transport");

  constructor(
    private readonly domain: DomainService,
    private readonly transport: TransportService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.transport.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} mouvement(s) de transport retiré(s).`);
    });
    this.closing.register("les convois", {
      standing: (incidentId) =>
        this.transport.pending(incidentId).map(({ movement, holders }) => ({
          kind: "convoy",
          fate: movement.status === "en_route" ? "stays" : "ends",
          id: movement.id,
          label: movement.label,
          means: holders,
          militaryOnly: movement.side !== "civil" && holders.length === 0,
        })),
      settle: (incidentId, by) => {
        const n = this.transport.closeIncident(incidentId, CLOSED_REASON, by.username);
        if (n > 0) this.logger.log(`${incidentId} clos : ${n} mouvement(s) de transport annulé(s) avant leur départ.`);
      },
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.transport.documents(id));
  }
}
