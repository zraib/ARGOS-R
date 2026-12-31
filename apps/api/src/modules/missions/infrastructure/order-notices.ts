// ============================================================================
// IRIS — qui est prévenu d'un ordre, et quand (ADR 0046)
//
// Un ordre appelle un geste à chaque pas, et chaque pas a son destinataire :
//
//   ordre ou tâche donnés            le responsable de l'unité, qui accuse réception ;
//   empêchement signalé              celui qui a affecté l'unité, et son poste ;
//   ordre maintenu, unité relevée    le responsable de l'unité ;
//   unité reprise pour un autre incident   celui qui l'avait affectée : « le PC FAR est prévenu » ;
//   unité qui se dit sur zone        le PC tactique, qui confirme son arrivée.
//
// Le module s'inscrit aux transitions, comme la file du répartiteur : une alerte
// qui échoue ne fait jamais échouer un ordre.
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { farBase } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import { UsersService } from "@/modules/iam/users.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { MissionEvent } from "@/modules/missions/ports/mission-events.port";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { OrderStep } from "@/modules/realtime/realtime.service";
import { leadLabel } from "@/shared/leads";
import { FAR_ROLES, PCT_ROLES } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";

@Injectable()
export class OrderNotices implements OnModuleInit {
  constructor(
    private readonly missions: MissionService,
    private readonly domain: DomainService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
  ) {}

  onModuleInit(): void {
    this.missions.observe((event) => this.tell(event));
  }

  private tell(event: MissionEvent): void {
    if (event.closing) return;
    const { mission } = event;
    if (mission.payload.kind !== "order" && mission.payload.kind !== "task") return;
    const { unitId } = mission.payload;
    const unit = this.users.holdersOf("unit", unitId);
    const block = mission.impediments?.at(-1);
    switch (event.type) {
      case "mission.issued":
        return this.push(unit, "received", event, this.said(mission, unitId));
      case "mission.impeded":
        return this.push(this.issuers(mission), "impeded", event, block?.reason);
      case "mission.maintained":
        return this.push(unit, "maintained", event, block?.decision?.note);
      case "mission.cancelled":
        if (event.reassignedTo) this.push(this.issuers(mission), "taken", event, event.reassignedTo);
        // Une tâche emportée par la fin de l'affectation n'est pas une nouvelle de plus.
        else if (mission.payload.kind === "order") this.push(unit, "released", event, mission.reason);
        return;
      case "mission.milestone":
        if (mission.kind === "order" && mission.milestones.at(-1)?.key === "on_site") {
          this.push(this.seated(mission.incidentId, ["pct_chef", "pct_operations"]), "on_site", event);
        }
        return;
      default:
        return;
    }
  }

  /** Celui qui a donné l'ordre, et ceux qui tiennent la même fonction pour cet incident. */
  private issuers(mission: MissionSnapshot): string[] {
    const role = mission.from.role as Role;
    const incident = this.domain.findIncident(mission.incidentId);
    const peers =
      role === "coia" || role === "strategic"
        ? this.users.listByRole(role).map((u) => u.matricule)
        : FAR_ROLES.includes(role) && incident
          ? this.seated(farBase(incident), ["far_chef", "far_operations"])
          : PCT_ROLES.includes(role)
            ? this.seated(mission.incidentId, ["pct_chef", role])
            : [];
    return [...(mission.from.userId ? [mission.from.userId] : []), ...peers];
  }

  /** Les comptes désignés sur cet incident pour l'une de ces fonctions. */
  private seated(incidentId: string, roles: readonly Role[]): string[] {
    return this.users
      .listDeployedOn(incidentId)
      .filter((u) => u.roles.some((r) => roles.includes(r as Role)))
      .map((u) => u.matricule);
  }

  private push(matricules: readonly string[], step: OrderStep, event: MissionEvent, note?: string): void {
    const { mission, actor } = event;
    if (mission.payload.kind !== "order" && mission.payload.kind !== "task") return;
    const to = [...new Set(matricules.map((m) => m.toLowerCase()))].filter((m) => m !== actor?.toLowerCase());
    if (to.length === 0) return;
    const { unitId } = mission.payload;
    this.notices.push(to, {
      kind: "order",
      step,
      missionId: mission.id,
      incidentId: mission.incidentId,
      unitId,
      unit: this.domain.findUnit(unitId)?.nom ?? unitId,
      byName: this.nameOf(actor),
      about: [unitId],
      ...(note ? { note } : {}),
    });
  }

  /** Le libellé de l'ordre sans le nom de l'unité, que l'alerte porte déjà. */
  private said(mission: MissionSnapshot, unitId: string): string {
    const head = `${this.domain.findUnit(unitId)?.nom} — `;
    return mission.label.startsWith(head) ? mission.label.slice(head.length) : mission.label;
  }

  private nameOf(username: string | undefined): string {
    if (!username) return "";
    try {
      return leadLabel(this.users.ownProfile(username));
    } catch {
      return username;
    }
  }
}
