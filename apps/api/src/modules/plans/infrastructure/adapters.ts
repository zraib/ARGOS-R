// ============================================================================
// IRIS — adaptateurs du registre des plans vers le reste de l'API
// ============================================================================

import type { UsersService } from "@/modules/iam/users.service";
import type { OrsecService } from "@/modules/orsec/application/orsec.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { PlansClock, PlansDirectory, PlansEvents, PlansJournal } from "@/modules/plans/ports/plans.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements PlansDirectory {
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

/** Un événement temps réel : les postes ouverts relisent le registre. */
export class RealtimePlansEvents implements PlansEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "plans" });
  }
}

/** La main courante du tableau ORSEC (qui émet, elle, l'événement `orsec`). */
export class OrsecPlansJournal implements PlansJournal {
  constructor(private readonly orsec: Pick<OrsecService, "notePlan">) {}

  note(active: boolean, label: string, username: string): void {
    this.orsec.notePlan(active, label, username);
  }
}

export class SystemClock implements PlansClock {
  now(): Date {
    return new Date();
  }
}
