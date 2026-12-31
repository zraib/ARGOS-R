// ============================================================================
// IRIS — une seule liste des unités d'une opération (ADR 0071)
//
// La fiche de l'incident nomme exactement les unités que l'opération tient :
//
//   cochée sur la fiche    un ordre part, comme depuis la répartition ;
//   décochée               son ordre s'annule, elle redevient disponible ;
//   affectée par un ordre  la fiche la nomme ;
//   ordre fini             la fiche ne la nomme plus.
//
// L'opération close garde sur sa fiche celles qui l'ont servie.
// ============================================================================

import { BadRequestException, ConflictException, Injectable, type OnApplicationBootstrap, type OnModuleInit } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import { AssignmentsService, type AssignmentDesk, type UnitChange } from "@/modules/domain/assignments.service";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { MissionService, type Reach } from "@/modules/missions/application/mission.service";
import type { MissionActor } from "@/modules/missions/domain/mission";
import type { MissionEvent } from "@/modules/missions/ports/mission-events.port";

/** Un ordre porte au plus deux cents caractères ; le titre de l'incident peut en avoir autant. */
const LABEL_CHARS = 200;

const ENDS = new Set<MissionEvent["type"]>(["mission.declined", "mission.completed", "mission.cancelled"]);

@Injectable()
export class SheetAssignments implements AssignmentDesk, OnModuleInit, OnApplicationBootstrap {
  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
    private readonly visibility: VisibilityService,
    private readonly assignments: AssignmentsService,
  ) {}

  onModuleInit(): void {
    this.assignments.register(this);
    this.missions.observe((event) => this.follow(event));
  }

  /** Un ordre d'avant l'ADR 0071 n'avait pas inscrit son unité sur la fiche. */
  async onApplicationBootstrap(): Promise<void> {
    for (const { incidentId, payload } of await this.missions.list({ kind: "order", openOnly: true })) {
      if (payload.kind === "order") this.domain.nameUnit(incidentId, payload.unitId);
    }
  }

  async check(change: UnitChange, incidentId: string | undefined, by: AuthUser): Promise<void> {
    const reaches = this.reachOf(by);
    for (const id of change.joining) {
      if (!this.domain.findUnit(id)) throw new BadRequestException(`Unité inconnue : ${id}.`);
      this.refuse(await this.missions.heldElsewhere(id, incidentId, by.role, reaches));
    }
    if (!incidentId) return;
    for (const id of change.leaving) this.refuse(await this.missions.keptOn(id, incidentId, by.role));
  }

  async assign(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void> {
    const titre = this.domain.findIncident(incidentId)?.titre ?? incidentId;
    const reaches = this.reachOf(by);
    for (const unitId of unitIds) {
      await this.missions.issue(
        {
          incidentId,
          label: `${this.domain.findUnit(unitId)?.nom ?? unitId} — ${titre}`.slice(0, LABEL_CHARS),
          from: this.actor(by),
          to: { role: "resp_unit", entity: unitId },
          payload: { kind: "order", unitId },
        },
        by.username,
        reaches,
      );
    }
  }

  async release(incidentId: string, unitIds: readonly string[], by: AuthUser): Promise<void> {
    for (const id of unitIds) await this.missions.withdraw(id, incidentId, this.actor(by), `Retirée de la fiche de ${incidentId}.`);
  }

  private follow({ type, mission, closing }: MissionEvent): void {
    if (mission.payload.kind !== "order" || closing) return;
    if (type === "mission.issued") this.domain.nameUnit(mission.incidentId, mission.payload.unitId);
    else if (ENDS.has(type)) this.domain.withdrawUnit(mission.incidentId, mission.payload.unitId);
  }

  private actor(by: AuthUser): MissionActor {
    return { role: by.role, userId: by.username };
  }

  private reachOf(by: AuthUser): Reach {
    return incidentReach(by, this.domain, this.visibility);
  }

  private refuse(why: string | undefined): void {
    if (why) throw new ConflictException(why);
  }
}
