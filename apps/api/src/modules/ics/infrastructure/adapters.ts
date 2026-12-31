// ============================================================================
// IRIS — adaptateurs des formulaires ICS vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { IcsClock, IcsDirectory, IcsEvents, IcsIncidents } from "@/modules/ics/ports/ics.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements IcsDirectory {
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
export class DomainIncidents implements IcsIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  exists(incidentId: string): boolean {
    return this.domain.findIncident(incidentId) !== undefined;
  }
}

/**
 * Un événement temps réel : les postes ouverts relisent les formulaires. Le
 * flux ne porte rien d'autre : chaque poste relit ce que sa portée lui donne.
 */
export class RealtimeIcsEvents implements IcsEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "ics" });
  }
}

export class SystemClock implements IcsClock {
  now(): Date {
    return new Date();
  }
}
