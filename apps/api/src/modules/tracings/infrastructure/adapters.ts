// ============================================================================
// IRIS — adaptateurs des tracés vers le reste de l'API
// ============================================================================

import { unitsNamedOn, type DomainService } from "@/modules/domain/domain.service";
import { hiddenNameIn } from "@/modules/domain/means-names";
import { everyoneOn, tacticalOn } from "@/modules/domain/on-operation";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { Tracing, TracingDesk, TracingStepKind } from "@/modules/tracings/domain/tracings";
import type { TracingClock, TracingDirectory, TracingEvents, TracingIncidents } from "@/modules/tracings/ports/tracings.ports";
import type { Role } from "@/shared/permissions";

/** Ceux qui tracent, et le PC au nom duquel ils le font (réponse 51). */
export const DESK_OF: Partial<Record<Role, TracingDesk>> = {
  far_chef: "far",
  far_planification: "far",
  far_operations: "far",
  pct_chef: "pct",
  pct_securite: "pct",
  pct_operations: "pct",
  pco_operations: "pco",
};

/** Côté civil : la cellule en face, et le Secrétariat Général qui tient le dossier. */
const CIVIL_TOLD: readonly Role[] = ["pco_operations", "pco_secretariat"];

export class DomainTracingIncidents implements TracingIncidents {
  constructor(private readonly domain: DomainService) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived && inc.st !== "closed";
  }

  isKept(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived;
  }

  hasUnit(incidentId: string, unitId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && unitsNamedOn(inc).includes(unitId);
  }

  unitName(unitId: string): string | undefined {
    return this.domain.listUnits().find((u) => u.id === unitId)?.nom;
  }

  hiddenNameIn(incidentId: string, text: string): string | undefined {
    return hiddenNameIn(this.domain, incidentId, text);
  }

  note(incidentId: string, line: string): void {
    this.domain.pushFeed(line, "bg-blue-500", incidentId);
  }
}

export class AccountTracingDirectory implements TracingDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

export class AccountTracingEvents implements TracingEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident" | "entitiesOnIncident">,
    private readonly users: Pick<UsersService, "listByRegion" | "listDeployedOn" | "holdersOf">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "tracings" });
  }

  moved(t: Tracing, step: TracingStepKind, by: { username: string; name: string }, note?: string): void {
    const to = [...new Set(this.told(t, step).map((m) => m.toLowerCase()))].filter((m) => m !== by.username.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, {
      kind: "tracing",
      step: step === "drawn" ? "planned" : step,
      tracingId: t.id,
      incidentId: t.incidentId,
      shape: t.kind,
      rule: t.rule,
      name: t.name,
      byName: by.name,
      ...(note ? { note } : {}),
    });
  }

  /** Prévu par le PC FAR, il attend le PC tactique ; en place, déplacé ou levé, il change le terrain de tous. */
  private told(t: Tracing, step: TracingStepKind): string[] {
    const inc = this.domain.findIncident(t.incidentId);
    if (!inc) return [];
    return step === "drawn" ? tacticalOn(this.users, inc.id) : everyoneOn(this.domain, this.users, inc, CIVIL_TOLD);
  }
}

export class SystemClock implements TracingClock {
  now(): Date {
    return new Date();
  }
}
