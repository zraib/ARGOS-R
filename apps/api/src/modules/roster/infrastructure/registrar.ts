// ============================================================================
// IRIS — la liste nominative et le parc de véhicules tiennent leurs entités
//
// Une unité, un abri ou un site mortuaire de démonstration dans lequel des
// opérateurs ont inscrit des personnes ou des véhicules n'est pas retiré
// quand `SEED_DEMO_DATA=off` : ses fiches resteraient sans entité. Et une
// entité qui tient encore des fiches ne se retire pas (ADR 0032) : on mute ou
// on retire d'abord ses personnes et ses véhicules. Le domaine ne connaît pas
// ce module ; c'est lui qui s'inscrit aux points d'accroche du domaine au
// démarrage.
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
    this.domain.registerDemoUsage((kind, id) => kind !== "incident" && this.roster.usesHolder(kind, id));
    this.domain.registerRemovalGuard((kind, id) => {
      const { members, vehicles } = this.roster.heldBy(kind, id);
      const parts: string[] = [];
      if (members > 0) parts.push(`${members} personne${members > 1 ? "s" : ""}`);
      if (vehicles > 0) parts.push(`${vehicles} véhicule${vehicles > 1 ? "s" : ""}`);
      return parts.length > 0 ? `${parts.join(" et ")} à muter ou retirer` : undefined;
    });
  }
}
