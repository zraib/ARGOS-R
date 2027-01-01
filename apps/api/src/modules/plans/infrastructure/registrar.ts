// ============================================================================
// IRIS — les plans suivent l'opération pour laquelle ils sont déclenchés
//
// Un plan déclenché pour une opération close resterait « déclenché », avec des
// actions en retard que plus personne ne peut faire. La clôture le lève (ADR
// 0061, 0084), comme la suppression de l'incident ; le retrait du seul PC FAR,
// non : les autres fonctions du plan agissent encore.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ClosingService } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { PlansService } from "@/modules/plans/application/plans.service";

/** L'auteur d'une levée que personne n'a décidée : la suppression d'un incident la cause. */
const SYSTEM = "Système";

@Injectable()
export class PlansRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Plans");

  constructor(
    private readonly domain: DomainService,
    private readonly plans: PlansService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.closing.register("les plans", {
      standing: (incidentId) => this.plans.serving(incidentId).map((p) => ({ kind: "plan", fate: "ends", id: p.id, label: p.name })),
      settle: (incidentId, by) => void this.plans.endFor(incidentId, by.username),
    });
    this.domain.registerIncidentCascade(async (incidentId) => {
      const n = this.plans.endFor(incidentId, SYSTEM, true);
      if (n > 0) this.logger.log(`${incidentId} supprimé : ${n} plan(s) levé(s).`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.plans.documents(id));
  }
}
