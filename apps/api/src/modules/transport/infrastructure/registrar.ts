// ============================================================================
// IRIS — les mouvements de transport suivent leurs incidents
//
// Le domaine ne connaît pas les mouvements : c'est ce module, qui dépend de
// lui, qui s'inscrit à ses points d'accroche au démarrage :
// - un incident supprimé emporte ses mouvements ;
// - un incident de démonstration pour lequel des opérateurs ont inscrit ou
//   suivi des mouvements n'est pas retiré quand `SEED_DEMO_DATA=off`.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { TransportService } from "@/modules/transport/application/transport.service";

@Injectable()
export class TransportRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Transport");

  constructor(
    private readonly domain: DomainService,
    private readonly transport: TransportService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.transport.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} mouvement(s) de transport retiré(s).`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.transport.documents(id));
  }
}
