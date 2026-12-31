// ============================================================================
// IRIS — adaptateurs des mouvements de transport vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { RosterService } from "@/modules/roster/application/roster.service";
import type { TrackingService } from "@/modules/tracking/tracking.service";
import type { TrackerFix } from "@/modules/transport/domain/movement";
import type {
  FleetVehicle,
  TransportClock,
  TransportDirectory,
  TransportEvents,
  TransportFleet,
  TransportIncidents,
  TransportTrackers,
} from "@/modules/transport/ports/transport.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements TransportDirectory {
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
export class DomainIncidents implements TransportIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  titleOf(incidentId: string): string | undefined {
    return this.domain.findIncident(incidentId)?.titre;
  }
}

/** Le parc de véhicules tenu par la liste nominative des unités. */
export class RosterFleet implements TransportFleet {
  constructor(private readonly roster: Pick<RosterService, "fleet" | "findVehicle">) {}

  find(vehicleId: string): FleetVehicle | undefined {
    return this.roster.findVehicle(vehicleId);
  }

  list(): FleetVehicle[] {
    return this.roster.fleet();
  }
}

/** Les traceurs en service posés sur des véhicules. */
export class RegistryTrackers implements TransportTrackers {
  constructor(private readonly tracking: Pick<TrackingService, "list">) {}

  async lastFix(vehicleIds: readonly string[]): Promise<TrackerFix | null> {
    const ids = new Set(vehicleIds);
    let best: { ll: [number, number]; at: number } | null = null;
    for (const t of await this.tracking.list()) {
      if (t.archived || t.target?.kind !== "vehicle" || !ids.has(t.target.id) || !t.last) continue;
      if (!best || t.last.at > best.at) best = { ll: t.last.ll, at: t.last.at };
    }
    return best ? { ll: best.ll, at: new Date(best.at).toISOString() } : null;
  }
}

/**
 * Un événement temps réel : les postes ouverts relisent les mouvements. Le
 * flux ne porte rien d'autre : chaque poste relit ce que sa portée lui donne.
 */
export class RealtimeTransportEvents implements TransportEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "transport" });
  }
}

export class SystemClock implements TransportClock {
  now(): Date {
    return new Date();
  }
}
