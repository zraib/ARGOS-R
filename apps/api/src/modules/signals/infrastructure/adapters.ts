// ============================================================================
// IRIS — adaptateurs des signalements vers le reste de l'API
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { DeclarationService } from "@/modules/domain/declaration.service";
import type { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import type { IncidentTypesService } from "@/modules/domain/incident-types.service";
import { llToSvg } from "@/modules/domain/provinces.data";
import type { VisibilityService } from "@/modules/domain/visibility.service";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { Signal } from "@/modules/signals/domain/signals";
import type { IncidentDraft, SignalIncidents, SignalsClock, SignalsDirectory, SignalsEvents } from "@/modules/signals/ports/signals.ports";
import { FAR_ROLES } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";

export class DomainSignalIncidents implements SignalIncidents<AuthUser> {
  constructor(
    private readonly domain: DomainService,
    private readonly declaration: Pick<DeclarationService, "open">,
    private readonly types: Pick<IncidentTypesService, "isValid">,
    private readonly visibility: VisibilityService,
  ) {}

  knowsType(type: string): boolean {
    return this.types.isValid(type);
  }

  open(signal: Signal, draft: IncidentDraft, by: AuthUser): string {
    const { x, y } = llToSvg(signal.ll);
    return this.declaration.open(
      {
        type: draft.type,
        titre: draft.title,
        region: signal.region,
        sev: draft.sev,
        st: "open",
        x,
        y,
        ll: signal.ll,
        ...(signal.desc ? { desc: signal.desc } : {}),
        ...(signal.place ? { adresse: signal.place } : {}),
      },
      by,
    ).id;
  }

  isOpenFor(incidentId: string, by: AuthUser): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && inc.st !== "closed" && !inc.archived && incidentReach(by, this.domain, this.visibility)(incidentId);
  }

  note(incidentId: string, line: string): void {
    this.domain.pushFeed(line, "bg-or-500", incidentId);
  }
}

export class UsersDirectory implements SignalsDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

/** Ceux qui tranchent pour tout le pays ; la Cellule opérations du PC opérationnel pour sa région. */
const NATIONAL: readonly Role[] = ["coia", "strategic", "interieur"];

export class AccountSignalsEvents implements SignalsEvents {
  constructor(
    private readonly domain: Pick<DomainService, "listIncidents">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion" | "listDeployedOn">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  received(s: Signal): void {
    const far = this.domain
      .listIncidents()
      .filter((i) => i.region === s.region && i.st !== "closed" && !i.archived)
      .flatMap((i) => this.users.listDeployedOn(i.id))
      .filter((u) => u.roles.some((r) => FAR_ROLES.includes(r as Role) && r !== "far_planification" && r !== "far_logistique"));
    const deciders = [...NATIONAL.flatMap((r) => this.users.listByRole(r)), ...this.users.listByRegion(s.region, ["pco_operations"]), ...far];
    const to = [...new Set(deciders.map((u) => u.matricule.toLowerCase()))].filter((m) => m !== s.by.toLowerCase());
    if (to.length > 0) this.notices.push(to, { kind: "signal", step: "received", signalId: s.id, titre: s.title, region: s.region, byName: s.byName });
    this.realtime?.emit({ kind: "signals" });
  }

  decided(s: Signal): void {
    if (s.state === "pending" || !s.decision) return;
    this.notices.push([s.by], {
      kind: "signal",
      step: s.state,
      signalId: s.id,
      titre: s.title,
      region: s.region,
      byName: s.decision.byName,
      ...(s.incidentId ? { incidentId: s.incidentId } : {}),
      ...(s.decision.note ? { note: s.decision.note } : {}),
    });
    this.realtime?.emit({ kind: "signals" });
  }
}

export class SystemClock implements SignalsClock {
  now(): Date {
    return new Date();
  }
}
