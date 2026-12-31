// ============================================================================
// IRIS — adaptateurs de la file du répartiteur vers le reste de l'API
// ============================================================================

import type { DomainService, Incident } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { MissionService } from "@/modules/missions/application/mission.service";
import { MissionActorError, MissionValidationError } from "@/modules/missions/domain/mission-errors";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { NeedValidationError, type DispatchNeed, type NeedSide } from "@/modules/dispatch/domain/needs";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { NoticeInput } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";
import type {
  DispatchClock,
  DispatchDirectory,
  DispatchEvents,
  DispatchIncidents,
  DispatchNotices,
  DispatchOrders,
  DispatchUnits,
  NeedAnswer,
  NeedIncident,
  OrderRequest,
} from "@/modules/dispatch/ports/dispatch.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements DispatchDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return leadLabel(p);
    } catch {
      // Compte absent du registre (jeton de développement) : le matricule.
      return username;
    }
  }
}

/** Les incidents tenus par le domaine. */
export class DomainIncidents implements DispatchIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  find(incidentId: string): NeedIncident | undefined {
    const inc = this.domain.findIncident(incidentId);
    return inc ? { type: inc.type, point: [inc.ll[0], inc.ll[1]] } : undefined;
  }
}

/** Les unités tenues par le domaine. */
export class DomainUnits implements DispatchUnits {
  constructor(private readonly domain: Pick<DomainService, "findUnit" | "sideOf" | "shareMeans">) {}

  sideOf(unitId: string): NeedSide | undefined {
    return this.domain.sideOf("unit", unitId);
  }

  share(incidentId: string, unitId: string, by: string): void {
    this.domain.shareMeans(incidentId, "unit", unitId, by);
  }

  nameOf(unitId: string): string | undefined {
    return this.domain.findUnit(unitId)?.nom;
  }
}

/** États d'un ordre qui tient encore l'unité. */
const OPEN = new Set(["issued", "accepted", "in_progress"]);

/** Les ordres passent par la boucle des missions, comme depuis l'écran de répartition. */
export class MissionOrders implements DispatchOrders {
  constructor(private readonly missions: Pick<MissionService, "list" | "issue">) {}

  async engaged(unitId: string): Promise<boolean> {
    const orders = await this.missions.list({ kind: "order" });
    return orders.some((m) => OPEN.has(m.state) && m.payload.kind === "order" && m.payload.unitId === unitId);
  }

  async issue(request: OrderRequest): Promise<string> {
    try {
      const mission = await this.missions.issue(
        {
          incidentId: request.incidentId,
          label: request.label,
          from: request.from,
          to: { role: "resp_unit", entity: request.unitId },
          payload: { kind: "order", unitId: request.unitId, note: request.note, ...(request.etaMin !== undefined ? { etaMin: request.etaMin } : {}) },
        },
        request.from.userId,
      );
      return mission.id;
    } catch (e) {
      // La boucle refuse l'ordre (objet trop long, émetteur illisible) : c'est la saisie qui ne va pas.
      if (e instanceof MissionValidationError || e instanceof MissionActorError) throw new NeedValidationError(e.message);
      throw e;
    }
  }
}

/**
 * Un événement temps réel : les postes ouverts relisent la file. Le flux ne
 * porte rien d'autre : chaque poste relit ce que sa portée lui donne.
 */
export class RealtimeDispatchEvents implements DispatchEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "dispatch" });
  }
}

/** Où siège le PC FAR qui conduit cet incident : sur le sien, ou sur celui pour lequel il a été activé (ADR 0042). */
function farBase(incident: Pick<Incident, "id" | "command">): string {
  const far = incident.command?.far;
  return far?.leadId && !far.ended ? far.leadId : incident.id;
}

/** Qui sert une demande faite au PC opérationnel, et qui dirige celui-ci. */
const CIVIL_SERVERS: readonly Role[] = ["pco_operations", "pco_logistique", "wali"];
/** Au PC FAR, la demande arrive au chef ; son opérations et sa logistique la préparent. */
const FAR_SERVERS: readonly Role[] = ["far_chef", "far_operations", "far_logistique"];

/**
 * Qui est prévenu (réponses du commandement, 31 décembre 2026) : une demande de
 * moyen militaire va au chef du PC FAR, « le COIA est dans la boucle ».
 */
export class AccountDispatchNotices implements DispatchNotices {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion" | "listDeployedOn">,
    private readonly notices: Pick<NoticesService, "push">,
  ) {}

  requested(need: DispatchNeed): void {
    const incident = this.domain.findIncident(need.incidentId);
    if (!incident) return;
    const targets =
      need.to === "civil"
        ? this.users.listByRegion(incident.region, CIVIL_SERVERS)
        : [...this.users.listDeployedOn(farBase(incident)).filter((u) => u.roles.some((r) => FAR_SERVERS.includes(r as Role))), ...this.users.listByRole("coia")];
    this.push(targets.map((u) => u.matricule).filter((m) => m !== need.by), {
      kind: "means_requested",
      needId: need.id,
      incidentId: need.incidentId,
      label: need.label,
      urgency: need.urgency,
      from: need.from,
      byName: need.entity?.name || need.byName || need.by,
    });
  }

  answered(need: DispatchNeed, answer: NeedAnswer): void {
    this.push([need.by], {
      kind: "means_answered",
      needId: need.id,
      incidentId: need.incidentId,
      label: need.label,
      outcome: answer.outcome,
      detail: answer.outcome === "served" ? answer.unitName : answer.note,
    });
  }

  private push(matricules: string[], notice: NoticeInput): void {
    if (matricules.length > 0) this.notices.push([...new Set(matricules.map((m) => m.toLowerCase()))], notice);
  }
}

export class SystemClock implements DispatchClock {
  now(): Date {
    return new Date();
  }
}
