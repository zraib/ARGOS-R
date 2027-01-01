// ============================================================================
// IRIS — adaptateurs du registre des plans vers le reste de l'API
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { seatedOn } from "@/modules/domain/on-operation";
import type { VisibilityService } from "@/modules/domain/visibility.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { OrsecService } from "@/modules/orsec/application/orsec.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { PlanCall, PlanJournalKind, PlanOperation, PlansClock, PlansDirectory, PlansEvents, PlansIncidents, PlansJournal } from "@/modules/plans/ports/plans.ports";
import { leadLabel } from "@/shared/leads";
import type { Role } from "@/shared/permissions";
import { REGIONAL_ROLES, isDeployableRole } from "@/shared/responsibilities";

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

export class DomainPlansIncidents implements PlansIncidents<AuthUser> {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  open(id: string): PlanOperation | undefined {
    const inc = this.domain.findIncident(id);
    return inc && inc.st !== "closed" && !inc.archived ? { id: inc.id, title: inc.titre, region: inc.region } : undefined;
  }

  titleOf(id: string): string | undefined {
    return this.domain.findIncident(id)?.titre;
  }

  reach(user: AuthUser): (incidentId: string) => boolean {
    return incidentReach(user, this.domain, this.visibility);
  }

  note(id: string, line: string): void {
    this.domain.pushFeed(line, "bg-or-500", id);
  }
}

/**
 * Les postes ouverts relisent le registre ; ceux qu'un plan fait agir reçoivent
 * une alerte, avec le nombre d'actions de leur fonction. Une fonction de région
 * est prévenue dans les régions du plan ; une fonction de PC, sur l'opération
 * visée, ou partout quand le plan est déclenché à titre préventif.
 */
export class AccountPlansEvents implements PlansEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion" | "listDeployedOn">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "plans" });
  }

  called(call: PlanCall): void {
    // Un compte qui tient deux fonctions reçoit une seule alerte, avec la somme.
    const counts = new Map<string, number>();
    for (const { owner, count } of call.tasks) {
      for (const m of new Set(this.holders(owner, call).map((x) => x.toLowerCase()))) counts.set(m, (counts.get(m) ?? 0) + count);
    }
    counts.delete(call.by.toLowerCase());
    for (const tasks of new Set(counts.values())) {
      this.notices.push([...counts].filter(([, n]) => n === tasks).map(([m]) => m), {
        kind: "plan",
        step: call.step,
        planId: call.planId,
        name: call.name,
        tasks,
        ...(call.incidentId ? { incidentId: call.incidentId } : {}),
        byName: call.byName,
      });
    }
  }

  private holders(owner: Role, call: PlanCall): string[] {
    if (REGIONAL_ROLES.includes(owner) && call.regions.length > 0) return call.regions.flatMap((r) => this.users.listByRegion(r, [owner])).map((u) => u.matricule);
    const inc = call.incidentId && isDeployableRole(owner) ? this.domain.findIncident(call.incidentId) : undefined;
    return inc ? seatedOn(this.users, inc, [owner]) : this.users.listByRole(owner).map((u) => u.matricule);
  }
}

/** La main courante du tableau ORSEC (qui émet, elle, l'événement `orsec`). */
export class OrsecPlansJournal implements PlansJournal {
  constructor(private readonly orsec: Pick<OrsecService, "notePlan">) {}

  note(kind: PlanJournalKind, label: string, username: string): void {
    this.orsec.notePlan(kind, label, username);
  }
}

export class SystemClock implements PlansClock {
  now(): Date {
    return new Date();
  }
}
