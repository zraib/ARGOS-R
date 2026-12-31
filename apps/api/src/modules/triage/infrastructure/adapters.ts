// ============================================================================
// IRIS — adaptateurs du triage de masse vers le reste de l'API
// ============================================================================

import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { TriageClock, TriageDirectory, TriageEvents } from "@/modules/triage/ports/triage.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements TriageDirectory {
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

/** Un événement temps réel : les postes ouverts relisent le triage. */
export class RealtimeTriageEvents implements TriageEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "triage" });
  }
}

export class SystemClock implements TriageClock {
  now(): Date {
    return new Date();
  }
}
