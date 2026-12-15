// ============================================================================
// IRIS — adaptateurs de la liste nominative et du parc de véhicules vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { RosterClock, RosterDirectory, RosterEvents, RosterUnit, RosterUnits } from "@/modules/roster/ports/roster.ports";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements RosterDirectory {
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

/** Les unités tenues par le domaine. */
export class DomainUnits implements RosterUnits {
  constructor(private readonly domain: Pick<DomainService, "findUnit" | "listUnits">) {}

  find(unitId: string): RosterUnit | undefined {
    const u = this.domain.findUnit(unitId);
    return u ? { id: u.id, name: u.nom, declared: u.eff } : undefined;
  }

  list(): RosterUnit[] {
    return this.domain.listUnits().map((u) => ({ id: u.id, name: u.nom, declared: u.eff }));
  }
}

/** Un événement temps réel : les postes qui montrent ces unités relisent leur liste et leur parc. */
export class RealtimeRosterEvents implements RosterEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(unitIds: string[]): void {
    this.realtime?.emit({ kind: "roster", unitIds });
  }
}

export class SystemClock implements RosterClock {
  now(): Date {
    return new Date();
  }
}
