import { Inject, Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { demoDataEnabled } from "@/common/demo-data";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import { demoMissions, type DemoMission } from "@/modules/missions/infrastructure/demo-missions";
import { MISSION_ID_GENERATOR, type MissionIdGenerator } from "@/modules/missions/ports/mission-id.port";
import { MISSION_REPOSITORY, type MissionRepository } from "@/modules/missions/ports/mission-repository.port";

const OPEN_STATES = new Set(["issued", "accepted", "in_progress"]);

type Post = Pick<MissionSnapshot, "kind" | "incidentId" | "to">;
const samePost = (a: Post) => (b: Post): boolean => a.kind === b.kind && a.incidentId === b.incidentId && a.to.entity === b.to.entity;

/**
 * Donne leur ordre aux unités que la démonstration engage (ADR 0080).
 *
 * Un ordre encore intact suit l'heure : il franchit au redémarrage les pas que
 * le temps a rendus passés. Une unité à qui un opérateur a déjà donné un ordre
 * sur l'incident, même annulé depuis, n'en reçoit pas d'autre. L'ordre s'inscrit
 * sans passer par le service : semer n'est pas un geste, personne n'a à en
 * être averti.
 */
@Injectable()
export class DemoOrdersRegistrar implements OnApplicationBootstrap {
  constructor(
    private readonly domain: DomainService,
    @Inject(MISSION_REPOSITORY) private readonly repo: MissionRepository,
    @Inject(MISSION_ID_GENERATOR) private readonly ids: MissionIdGenerator,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!demoDataEnabled()) return;
    const incidents = SEED_INCIDENTS.flatMap((i) => this.domain.findIncident(i.id) ?? []);
    for (const seed of demoMissions(incidents, new Date())) {
      const kept = await this.repo.findAll();
      const mine = kept.find(samePost(seed));
      if (mine ? mine.seeded : this.serves(seed, kept)) await this.repo.save({ ...seed, id: mine?.id ?? (await this.ids.next()) });
    }
  }

  /** La fiche nomme encore l'unité, l'unité n'est pas à une autre opération, et une tâche suit l'ordre qui l'a amenée. */
  private serves(seed: DemoMission, kept: readonly MissionSnapshot[]): boolean {
    const incident = this.domain.findIncident(seed.incidentId);
    if (!incident || (incident.st === "closed") !== (seed.state === "completed") || !unitsNamedOn(incident).includes(seed.to.entity ?? "")) return false;
    if (seed.kind === "task") return !!kept.find(samePost({ ...seed, kind: "order" }))?.seeded;
    return seed.state === "completed" || !kept.some((m) => m.kind === "order" && OPEN_STATES.has(m.state) && m.to.entity === seed.to.entity);
  }
}
