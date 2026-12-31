// ============================================================================
// IRIS — le registre des engagements s'accroche au domaine et au jeu de démonstration
//
//   - un incident supprimé emporte ses engagements : personnes et véhicules
//     rendus disponibles, matériel réintégré au parc ;
//   - un incident clos rend personnes et véhicules ; le matériel attend que son
//     responsable dise ce qui est rentré (ADR 0061) ;
//   - un incident de démonstration sur lequel des opérateurs ont engagé n'est
//     pas retiré quand `SEED_DEMO_DATA=off` ;
//   - démonstration : les personnes et véhicules semés « en mission » au
//     séisme d'Al Haouz reçoivent leur engagement, une fois ; démonstration
//     coupée : ces engagements partent avec leurs fiches.
// ============================================================================

import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleInit } from "@nestjs/common";
import { demoDataEnabled } from "@/common/demo-data";
import { CLOSED_REASON, ClosingService, RETREAT_REASON, type StandingEntry } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { RosterService } from "@/modules/roster/application/roster.service";
import { demoEngagedAt } from "@/modules/roster/infrastructure/demo-roster";
import type { Engagement } from "@/modules/engagements/domain/engagements";
import { EngagementsService } from "@/modules/engagements/application/engagements.service";

/** La mission de démonstration selon l'entité qui envoie. */
const DEMO_MISSION = {
  unit: "Recherche, sauvetage et soutien — Al Haouz",
  hospital: "Renfort médical — Al Haouz",
  field_hospital: "Soins de l'avant — Al Haouz",
  shelter: "Gestion de l'hébergement d'urgence",
  morgue: "Identification des victimes",
} as const;

const LENT = { person: "people", vehicle: "vehicles", stock: "equipment" } as const;

/** Une ligne par entité qui prête, et par nature : « 12 personnes du 1er bataillon », jamais douze lignes. */
function lentTo(engagements: readonly Engagement[]): StandingEntry[] {
  const lines = new Map<string, StandingEntry>();
  for (const e of engagements) {
    const kind = LENT[e.kind];
    const key = `${kind}/${e.holderKind}/${e.holderId}`;
    const line = lines.get(key);
    if (line) line.count! += e.qty;
    else {
      lines.set(key, {
        kind,
        fate: kind === "equipment" ? "stays" : "ends",
        id: e.holderId,
        label: e.holderName,
        count: e.qty,
        means: [{ kind: e.holderKind, id: e.holderId }],
      });
    }
  }
  return [...lines.values()];
}

@Injectable()
export class EngagementsRegistrar implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger("Engagements");

  constructor(
    private readonly domain: DomainService,
    private readonly roster: RosterService,
    private readonly engagements: EngagementsService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const n = this.engagements.releaseIncident(incidentId);
      if (n) this.logger.log(`${incidentId} : ${n} engagement(s) clos d'office.`);
    });
    this.closing.register("les engagements", {
      standing: (incidentId) => lentTo(this.engagements.openOn(incidentId)),
      settle: (incidentId, by) => {
        const n = this.engagements.closeIncident(incidentId, CLOSED_REASON, by.username);
        if (n) this.logger.log(`${incidentId} clos : ${n} personne(s) et véhicule(s) rendus.`);
      },
      retreat: {
        standing: (incidentId) => lentTo(this.engagements.openOn(incidentId).filter(this.leaves)),
        settle: (incidentId, by) => void this.engagements.closeIncident(incidentId, RETREAT_REASON, by.username, this.leaves),
      },
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.engagements.documents(id));
  }

  /** Prêtés par une unité ou un hôpital militaire, ils partent avec le PC FAR ; un site qui reste ouvert garde les siens (ADR 0063). */
  private readonly leaves = (e: Engagement): boolean => (e.holderKind === "unit" || e.holderKind === "hospital") && this.domain.sideOf(e.holderKind, e.holderId) === "military";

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
