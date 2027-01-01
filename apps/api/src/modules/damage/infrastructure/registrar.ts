// ============================================================================
// IRIS — la part du relevé des dommages dans une opération (ADR 0092)
//
// On ne clôt pas une opération tant que des gens sont sans abri : on les
// oriente, ou l'on retourne constater qu'ils se sont relogés. Une opération
// supprimée emporte ses fiches.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DamageService } from "@/modules/damage/application/damage.service";
import { ClosingService } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";

@Injectable()
export class DamageRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Dommages");

  constructor(
    private readonly damage: DamageService,
    private readonly closing: ClosingService,
    private readonly domain: DomainService,
  ) {}

  onModuleInit(): void {
    this.closing.register("le relevé des dommages", {
      standing: (incidentId) => this.damage.homeless(incidentId).map((x) => ({ kind: "homeless", fate: "blocks", id: x.id, label: x.label, count: x.people })),
    });
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.damage.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} fiche(s) de dommages retirée(s).`);
    });
  }
}
