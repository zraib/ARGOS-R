// ============================================================================
// IRIS — les relevés de capacité démarrent quand tous les registres sont prêts
//
// Le premier relevé attend la fin du démarrage : pris plus tôt, il compterait
// des personnes et des véhicules dont l'engagement n'est pas encore relu.
// ============================================================================

import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from "@nestjs/common";
import { demoDataEnabled } from "@/common/demo-data";
import { CapacityHistoryService } from "@/modules/capacity-history/application/capacity-history.service";
import { demoReadings } from "@/modules/capacity-history/infrastructure/demo-readings";
import { demoEngagedAt } from "@/modules/roster/infrastructure/demo-roster";

@Injectable()
export class CapacityHistoryRegistrar implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("Relevés de capacité");

  constructor(private readonly history: CapacityHistoryService) {}

  onApplicationBootstrap(): void {
    if (demoDataEnabled()) {
      const now = new Date();
      const n = this.history.sowDemo(demoReadings(this.history.reading(), demoEngagedAt(now), now));
      if (n) this.logger.log(`${n} relevés de démonstration inscrits.`);
    } else {
      const n = this.history.dropDemo();
      if (n) this.logger.log(`${n} relevé(s) de démonstration retiré(s).`);
    }
    this.history.start();
  }

  onModuleDestroy(): void {
    this.history.halt();
  }
}
