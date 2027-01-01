// ============================================================================
// IRIS — adaptateurs du briefing vers le reste de l'API
// ============================================================================

import type { Briefing } from "@/modules/briefings/domain/briefings";
import type { BriefingsClock, BriefingsDirectory, BriefingsEvents, BriefingsIncidents } from "@/modules/briefings/ports/briefings.ports";
import type { DomainService } from "@/modules/domain/domain.service";
import { hiddenNamesIn } from "@/modules/domain/means-names";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";

export class DomainBriefingsIncidents implements BriefingsIncidents {
  constructor(private readonly domain: DomainService) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived && inc.st !== "closed";
  }

  hiddenNamesIn(incidentId: string, text: string): string[] {
    return hiddenNamesIn(this.domain, incidentId, text);
  }
}

export class AccountBriefingsDirectory implements BriefingsDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

/** Les autorités civiles d'une région qui suivent l'opération, avec le Ministère de l'Intérieur. */
const CIVIL_READERS: readonly Role[] = ["wali", "pco_secretariat", "pco_operations", "pco_logistique"];

export class AccountBriefingsEvents implements BriefingsEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  fixed(b: Briefing): void {
    this.tell(b, b.side, b.by, b.byName, false);
  }

  given(b: Briefing): void {
    if (b.given) this.tell(b, b.side === "military" ? "civil" : "military", b.given.by, b.given.byName, true);
  }

  changed(): void {
    this.realtime?.emit({ kind: "briefings" });
  }

  private tell(b: Briefing, side: Briefing["side"], by: string, byName: string, given: boolean): void {
    const inc = this.domain.findIncident(b.incidentId);
    const to = [...new Set((side === "military" ? this.military(b.incidentId) : this.civil(inc?.region)).map((m) => m.toLowerCase()))].filter((m) => m !== by.toLowerCase());
    if (to.length > 0) this.notices.push(to, { kind: "briefing", briefingId: b.id, n: b.n, incidentId: b.incidentId, titre: inc?.titre ?? b.incidentId, given, byName });
  }

  /** Le COIA, et les officiers des PC installés sur l'opération. */
  private military(incidentId: string): string[] {
    const command = this.domain.findIncident(incidentId)?.command;
    const far = command?.far && !command.far.ended ? command.far : undefined;
    return [
      ...this.users.listByRole("coia").map((u) => u.matricule),
      ...(far?.seats ?? []).map((s) => s.matricule),
      ...(far ? (command?.tactical ?? []) : []).flatMap((p) => p.seats.map((s) => s.matricule)),
    ];
  }

  private civil(region: string | undefined): string[] {
    return [...this.users.listByRole("interieur"), ...(region ? this.users.listByRegion(region, CIVIL_READERS) : [])].map((u) => u.matricule);
  }
}

export class SystemClock implements BriefingsClock {
  now(): Date {
    return new Date();
  }
}
