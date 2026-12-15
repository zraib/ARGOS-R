// ============================================================================
// IRIS — les formulaires ICS suivent leur incident
//
// Le domaine ne connaît pas les formulaires : c'est ce module, qui dépend de
// lui, qui s'inscrit à ses deux points d'accroche au démarrage (même inversion
// que les boucles des missions) :
// - un incident supprimé emporte ses formulaires ;
// - un incident de démonstration documenté par des opérateurs n'est pas retiré
//   quand `SEED_DEMO_DATA=off` : leurs formulaires s'y rattachent.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { IcsService } from "@/modules/ics/application/ics.service";

@Injectable()
export class IcsIncidentRegistrar implements OnModuleInit {
  private readonly logger = new Logger("IcsCascade");

  constructor(
    private readonly domain: DomainService,
    private readonly ics: IcsService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.ics.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} formulaire(s) ICS retiré(s).`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.ics.documents(id));
  }
}
