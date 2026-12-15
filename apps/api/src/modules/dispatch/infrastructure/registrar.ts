// ============================================================================
// IRIS — la file du répartiteur suit ses incidents et ses ordres
//
// Ni le domaine ni les missions ne connaissent la file : c'est ce module, qui
// dépend d'eux, qui s'inscrit à leurs points d'accroche au démarrage (même
// inversion que les boucles des missions) :
// - un incident supprimé emporte ses besoins ;
// - un incident de démonstration pour lequel des opérateurs ont inscrit des
//   besoins n'est pas retiré quand `SEED_DEMO_DATA=off` ;
// - un ordre refusé par l'unité, ou annulé par son émetteur, remet dans la
//   file le besoin qu'il servait.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import { DispatchService } from "@/modules/dispatch/application/dispatch.service";

@Injectable()
export class DispatchRegistrar implements OnModuleInit {
  private readonly logger = new Logger("DispatchQueue");

  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
    private readonly dispatch: DispatchService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.dispatch.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} besoin(s) retiré(s) de la file.`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.dispatch.documents(id));
    this.missions.observe((event) => {
      if (event.mission.kind !== "order") return;
      const cause = event.type === "mission.declined" ? "declined" : event.type === "mission.cancelled" ? "cancelled" : null;
      if (!cause) return;
      if (this.dispatch.orderDropped(event.mission.id, cause, event.mission.reason ?? "", event.actor)) {
        this.logger.log(`${event.mission.id} ${cause === "declined" ? "refusé" : "annulé"} : son besoin revient dans la file.`);
      }
    });
  }
}
