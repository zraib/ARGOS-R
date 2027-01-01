// ============================================================================
// IRIS — la vigie prend son service quand la station est prête
//
// `HAZARD_WATCH=off` la laisse au repos : une station sans accès à l'extérieur,
// ou les tests. Le tableau de vigilance reste lisible, il dit alors ce que ses
// sources lui donnent.
// ============================================================================

import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from "@nestjs/common";
import { AnticipationService } from "@/modules/anticipation/application/anticipation.service";

@Injectable()
export class VigilRegistrar implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly anticipation: AnticipationService) {}

  onApplicationBootstrap(): void {
    if ((process.env.HAZARD_WATCH ?? "on").trim().toLowerCase() !== "off") this.anticipation.start();
  }

  onModuleDestroy(): void {
    this.anticipation.halt();
  }
}
