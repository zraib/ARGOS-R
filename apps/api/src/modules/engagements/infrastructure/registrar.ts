// ============================================================================
// IRIS — le registre des engagements s'accroche au domaine et au jeu de démonstration
//
//   - un incident supprimé emporte ses engagements : personnes et véhicules
//     rendus disponibles, matériel réintégré au parc ;
//   - un incident de démonstration sur lequel des opérateurs ont engagé n'est
//     pas retiré quand `SEED_DEMO_DATA=off` ;
//   - démonstration : les personnes et véhicules semés « en mission » au
//     séisme d'Al Haouz reçoivent leur engagement, une fois ; démonstration
//     coupée : ces engagements partent avec leurs fiches.
// ============================================================================

import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleInit } from "@nestjs/common";
import { demoDataEnabled } from "@/common/demo-data";
import { DomainService } from "@/modules/domain/domain.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { demoEngagedAt } from "@/modules/roster/infrastructure/demo-roster";
import { EngagementsService } from "@/modules/engagements/application/engagements.service";

/** La mission de démonstration selon l'entité qui envoie. */
const DEMO_MISSION = {
  unit: "Recherche, sauvetage et soutien — Al Haouz",
  hospital: "Renfort médical — Al Haouz",
  field_hospital: "Soins de l'avant — Al Haouz",
  shelter: "Gestion de l'hébergement d'urgence",
  morgue: "Identification des victimes",
} as const;

@Injectable()
export class EngagementsRegistrar implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger("Engagements");

  constructor(
    private readonly domain: DomainService,
    private readonly roster: RosterService,
    private readonly engagements: EngagementsService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const n = this.engagements.releaseIncident(incidentId);
      if (n) this.logger.log(`${incidentId} : ${n} engagement(s) clos d'office.`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.engagements.documents(id));
  }

  onApplicationBootstrap(): void {
    if (!demoDataEnabled()) {
      const n = this.engagements.dropDemo();
      if (n) this.logger.log(`${n} engagement(s) de démonstration retiré(s).`);
      return;
    }
    const cards = this.roster.demoInMission().map(({ ref, holderKind }) => ({ ref, mission: DEMO_MISSION[holderKind] }));
    const n = this.engagements.sowDemo(cards, "INC-2616", demoEngagedAt(new Date()));
    if (n) this.logger.log(`${n} engagement(s) de démonstration inscrit(s) sur INC-2616.`);
  }
}
