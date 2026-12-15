// ============================================================================
// IRIS — la liste nominative et le parc de véhicules tiennent leurs unités
//
// Une unité de démonstration dans laquelle des opérateurs ont inscrit des
// personnes ou des véhicules n'est pas retirée quand `SEED_DEMO_DATA=off` :
// ses fiches resteraient sans unité. Le domaine ne connaît pas ce module ;
// c'est lui qui s'inscrit au point d'accroche du domaine au démarrage.
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { RosterService } from "@/modules/roster/application/roster.service";

@Injectable()
export class RosterRegistrar implements OnModuleInit {
  constructor(
    private readonly domain: DomainService,
    private readonly roster: RosterService,
  ) {}

  onModuleInit(): void {
    this.domain.registerDemoUsage((kind, id) => kind === "unit" && this.roster.usesUnit(id));
  }
}
