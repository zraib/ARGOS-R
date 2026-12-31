// ============================================================================
// IRIS — qui est prévenu d'un ordre, et quand (ADR 0046, 0062)
//
// Un ordre appelle un geste à chaque pas, et chaque pas a son destinataire :
//
//   ordre ou tâche donnés            le responsable de l'unité, qui accuse réception ;
//   unité affectée                   le PC tactique, qui la mettra en œuvre, et la Place d'Armes dont elle part ;
//   empêchement ou refus             celui qui a donné l'ordre, et son poste ;
//   ordre maintenu, unité relevée    le responsable de l'unité, et le PC tactique qui la perd ;
//   unité reprise pour un autre incident   celui qui l'avait affectée, et le PC tactique ;
//   unité qui se dit sur zone        le PC tactique, qui confirme son arrivée ;
//   ordre ou tâche accomplis         celui qui l'a donné.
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
import { FAR_ROLES, PCT_ROLES, REGIONAL_ROLES } from "@/shared/responsibilities";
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
    const order = mission.payload.kind === "order";
    /** La mise en œuvre revient au PC tactique : il sait ce qu'il gagne et ce qu'il perd. */
    const employers = this.seated(mission.incidentId, ["pct_chef", "pct_operations"]);
    switch (event.type) {
      case "mission.issued":
        this.push(unit, "received", event, this.said(mission, unitId));
        if (order) this.push([...employers, ...this.garrison(mission, unitId)].filter((m) => !unit.includes(m)), "assigned", event);
        return;
      case "mission.impeded":
        return this.push(this.issuers(mission), "impeded", event, block?.reason);
      case "mission.declined":
        return this.push(this.issuers(mission), "declined", event, mission.reason);
      case "mission.completed":
        return this.push(this.issuers(mission), "done", event, this.said(mission, unitId));
      case "mission.maintained":
        return this.push(unit, "maintained", event, block?.decision?.note);
      case "mission.cancelled":
        if (event.reassignedTo) this.push([...this.issuers(mission), ...(order ? employers : [])], "taken", event, event.reassignedTo);
        // Une tâche emportée par la fin de l'affectation n'est pas une nouvelle de plus.
        else if (order) {
          this.push(unit, "released", event, mission.reason);
          this.push(employers.filter((m) => !unit.includes(m)), "withdrawn", event, mission.reason);
        }
        return;
      case "mission.milestone":
        if (mission.kind === "order" && mission.milestones.at(-1)?.key === "on_site") {
          this.push(employers, "on_site", event);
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
            : REGIONAL_ROLES.includes(role) && incident
              ? this.users.listByRegion(incident.region, [role]).map((u) => u.matricule)
              : [];
    return [...(mission.from.userId ? [mission.from.userId] : []), ...peers];
  }

  /** La Place d'Armes dont part une unité militaire, si l'opération est dans sa région : ailleurs, elle ne la verrait pas. */
  private garrison(mission: MissionSnapshot, unitId: string): string[] {
    const region = this.domain.regionOfEntity("unit", unitId);
    if (!region || this.domain.sideOf("unit", unitId) !== "military" || this.domain.findIncident(mission.incidentId)?.region !== region) return [];
    return this.users.listByRegion(region, ["place_arme"]).map((u) => u.matricule);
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
