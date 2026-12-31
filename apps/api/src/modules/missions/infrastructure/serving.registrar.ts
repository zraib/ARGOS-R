import { Injectable, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";

/**
 * Une entité sert l'incident dès qu'une boucle ouverte l'y attend.
 *
 * La fiche de l'incident ne nomme pas l'unité qu'un ordre y envoie. Sans cette
 * lecture, son responsable recevait un ordre pour un incident qu'il ne pouvait
 * pas ouvrir : la doctrine de visibilité ne lui montrait que ceux de sa région.
 */
@Injectable()
export class ServingRegistrar implements OnModuleInit {
  private readonly open = new Map<string, { incidentId: string; entity: string }>();

  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.missions.observe((event) => this.note(event.mission));
    for (const mission of await this.missions.list({ openOnly: true })) this.note(mission);
    this.domain.registerServing((incidentId) => [...this.open.values()].filter((o) => o.incidentId === incidentId).map((o) => o.entity));
  }

  private note(mission: MissionSnapshot): void {
    const { id, incidentId, state, to } = mission;
    if (to.entity && (state === "issued" || state === "accepted" || state === "in_progress")) this.open.set(id, { incidentId, entity: to.entity });
    else this.open.delete(id);
  }
}
