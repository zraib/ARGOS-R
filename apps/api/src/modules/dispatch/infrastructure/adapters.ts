// ============================================================================
// IRIS — adaptateurs de la file du répartiteur vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { MissionService } from "@/modules/missions/application/mission.service";
import { MissionActorError, MissionValidationError } from "@/modules/missions/domain/mission-errors";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { NeedValidationError } from "@/modules/dispatch/domain/needs";
import type {
  DispatchClock,
  DispatchDirectory,
  DispatchEvents,
  DispatchIncidents,
  DispatchOrders,
  DispatchUnits,
  NeedIncident,
  OrderRequest,
} from "@/modules/dispatch/ports/dispatch.ports";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements DispatchDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return [p.grade, p.nom].filter(Boolean).join(" ");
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
  constructor(private readonly domain: Pick<DomainService, "findUnit">) {}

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

export class SystemClock implements DispatchClock {
  now(): Date {
    return new Date();
  }
}
