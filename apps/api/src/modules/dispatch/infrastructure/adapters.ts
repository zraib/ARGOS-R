// ============================================================================
// IRIS — adaptateurs de la file du répartiteur vers le reste de l'API
// ============================================================================

import type { DomainService, Incident } from "@/modules/domain/domain.service";
import { farActive } from "@/modules/domain/command.rules";
import type { UsersService } from "@/modules/iam/users.service";
import type { MissionService } from "@/modules/missions/application/mission.service";
import { MissionActorError, MissionValidationError } from "@/modules/missions/domain/mission-errors";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { ALERT_AFTER_MIN, cellOf, type NeedCell, type NeedLevel } from "@/modules/dispatch/domain/levels";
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
    if (!inc) return undefined;
    const far = farActive(inc);
    return {
      type: inc.type,
      point: [inc.ll[0], inc.ll[1]],
      posts: { far, tactical: far && (inc.command?.tactical ?? []).length > 0 },
      open: inc.st !== "closed" && !inc.archived,
    };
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

/** À chaque PC, qui reçoit une demande : le chef, et la cellule que sa nature désigne (le Soutien médical relève de la logistique). */
const DESK: Record<"pct" | "far" | "pco", { chef: Role; cells: Record<NeedCell, Role> }> = {
  pct: { chef: "pct_chef", cells: { operations: "pct_operations", logistics: "pct_logistique", medical: "pct_logistique" } },
  far: { chef: "far_chef", cells: { operations: "far_operations", logistics: "far_logistique", medical: "far_logistique" } },
  pco: { chef: "wali", cells: { operations: "pco_operations", logistics: "pco_logistique", medical: "pco_logistique" } },
};

/**
 * Qui est prévenu (réponses du commandement, 31 décembre 2026) : la demande va
 * d'elle-même à la bonne cellule ; pour une demande de concours, « le COIA est
 * dans la boucle » ; sans réponse, on alerte le niveau au-dessus.
 */
export class AccountDispatchNotices implements DispatchNotices {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion" | "listDeployedOn" | "holdersOf">,
    private readonly notices: Pick<NoticesService, "push">,
  ) {}

  requested(need: DispatchNeed, sender: string): void {
    const watching = need.from === "civil" && need.level === "far" ? this.users.listByRole("coia").map((u) => u.matricule) : [];
    this.push([...this.at(need.level, need), ...watching].filter((m) => m !== sender), {
      kind: "means_requested",
      needId: need.id,
      incidentId: need.incidentId,
      label: need.label,
      urgency: need.urgency,
      from: need.from,
      byName: need.entity?.name || need.byName || need.by,
    });
  }

  answered(need: DispatchNeed, answer: NeedAnswer, matricules: string[]): void {
    this.push(matricules, {
      kind: "means_answered",
      needId: need.id,
      incidentId: need.incidentId,
      label: need.label,
      outcome: answer.outcome,
      detail: answer.outcome === "served" ? answer.unitName : answer.outcome === "forwarded" ? answer.level : answer.note,
    });
  }

  overdue(need: DispatchNeed, above: NeedLevel | null): void {
    // Au-dessus du COIA, l'État-major général ; il voit tout le pays.
    const targets = above ? this.at(above, need) : this.users.listByRole("strategic").map((u) => u.matricule);
    this.push(targets, {
      kind: "means_overdue",
      needId: need.id,
      incidentId: need.incidentId,
      label: need.label,
      urgency: need.urgency,
      level: need.level,
      minutes: ALERT_AFTER_MIN[need.urgency],
    });
  }

  /** Les comptes d'un niveau que cette demande regarde. */
  private at(level: NeedLevel, need: DispatchNeed): string[] {
    const incident = this.domain.findIncident(need.incidentId);
    if (!incident) return [];
    if (level === "coia") return this.users.listByRole("coia").map((u) => u.matricule);
    if (level === "hospital") return need.hospital ? this.users.holdersOf("hospital", need.hospital.id) : [];
    const { chef, cells } = DESK[level];
    const roles: readonly Role[] = [chef, cells[cellOf(need.kind)]];
    if (level === "pco") return this.users.listByRegion(incident.region, roles).map((u) => u.matricule);
    return this.users
      .listDeployedOn(level === "far" ? farBase(incident) : incident.id)
      .filter((u) => u.roles.some((r) => roles.includes(r as Role)))
      .map((u) => u.matricule);
  }

  private push(matricules: string[], notice: NoticeInput): void {
    if (matricules.length > 0) this.notices.push([...new Set(matricules.map((m) => m.toLowerCase()))], notice);
  }
}

export class SystemClock implements DispatchClock {
  now(): Date {
    return new Date();
  }

  every(ms: number, fn: () => void): () => void {
    const t = setInterval(fn, ms);
    // La cadence ne retient pas le processus (arrêt, fin des tests).
    t.unref?.();
    return () => clearInterval(t);
  }
}
