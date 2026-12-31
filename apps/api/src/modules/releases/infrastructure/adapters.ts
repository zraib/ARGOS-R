// ============================================================================
// IRIS — adaptateurs des communiqués vers le reste de l'API
// ============================================================================

import { farBase } from "@/modules/domain/command.rules";
import type { DomainService } from "@/modules/domain/domain.service";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { Release } from "@/modules/releases/domain/releases";
import type { ReleaseClock, ReleaseDesk, ReleaseDirectory, ReleaseEvents, ReleaseIncidents } from "@/modules/releases/ports/releases.ports";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { ReleaseNotice, RealtimeService } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";

/** Au PC FAR, ceux qui relisent un texte : le chef et les deux cellules qui suivent l'opération. */
export const RELEASE_CHECKERS: readonly Role[] = ["far_chef", "far_planification", "far_operations"];
export const RELEASE_WRITER: Role = "pco_communication";
export const RELEASE_APPROVER: Role = "wali";

/** Les noms trop courts (« H2 ») se trouveraient partout. */
const SHORTEST_NAME = 4;

export class DomainReleaseIncidents implements ReleaseIncidents {
  constructor(private readonly domain: DomainService) {}

  isKept(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived;
  }

  militaryNameIn(text: string): string | undefined {
    return this.named(text, () => true);
  }

  hiddenNameIn(incidentId: string, text: string): string | undefined {
    const shared = new Set((this.domain.findIncident(incidentId)?.shares ?? []).map((s) => `${s.kind}:${s.id}`));
    return this.named(text, (key) => !shared.has(key));
  }

  note(incidentId: string, line: string): void {
    this.domain.pushFeed(line, "bg-blue-500", incidentId);
  }

  private named(text: string, counts: (key: string) => boolean): string | undefined {
    return this.domain
      .listMeansNames()
      .find((m) => m.nom.length >= SHORTEST_NAME && text.includes(m.nom) && counts(`${m.kind}:${m.id}`) && this.domain.sideOf(m.kind, m.id) !== "civil")?.nom;
  }
}

/** Les officiers du PC FAR de l'opération qui relisent ; vide tant qu'aucun PC FAR n'y est en place. */
function farCheckers(domain: Pick<DomainService, "findIncident">, users: Pick<UsersService, "listDeployedOn">, incidentId: string): string[] {
  const inc = domain.findIncident(incidentId);
  if (!inc) return [];
  return users
    .listDeployedOn(farBase(inc))
    .filter((u) => u.roles.some((r) => RELEASE_CHECKERS.includes(r as Role)))
    .map((u) => u.matricule);
}

export class AccountReleaseDirectory implements ReleaseDirectory {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "ownProfile" | "listDeployedOn">,
  ) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }

  deskOf(incidentId: string): ReleaseDesk {
    return farCheckers(this.domain, this.users, incidentId).length > 0 ? "far" : "coia";
  }
}

/** Ceux qui conduisent doivent savoir ce qui vient d'être dit au public. */
const TOLD: readonly Role[] = ["wali", "pco_secretariat", "pco_operations"];

export class AccountReleaseEvents implements ReleaseEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion" | "listDeployedOn">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "releases" });
  }

  moved(r: Release): void {
    const last = r.steps.at(-1);
    const turn = last && this.turn(r);
    if (turn) {
      const to = [...new Set(turn.to.map((m) => m.toLowerCase()))].filter((m) => m !== last.by.toLowerCase());
      if (to.length > 0) {
        this.notices.push(to, {
          kind: "release",
          step: turn.step,
          releaseId: r.id,
          incidentId: r.incidentId,
          titre: r.title,
          byName: last.byName,
          ...(last.note ? { note: last.note } : {}),
        });
      }
    }
    this.changed();
  }

  private turn(r: Release): { step: ReleaseNotice["step"]; to: string[] } | undefined {
    const inRegion = (roles: readonly Role[]) => {
      const region = this.domain.findIncident(r.incidentId)?.region;
      return region ? this.users.listByRegion(region, roles).map((u) => u.matricule) : [];
    };
    const byRole = (role: Role) => this.users.listByRole(role).map((u) => u.matricule);
    const far = farCheckers(this.domain, this.users, r.incidentId);
    switch (r.stage) {
      case "check":
        return { step: "check", to: far.length > 0 ? far : byRole("coia") };
      case "approval":
        return { step: "approval", to: inRegion([RELEASE_APPROVER]) };
      case "approved":
        return { step: "approved", to: inRegion([RELEASE_WRITER]) };
      case "draft":
        return { step: "returned", to: inRegion([RELEASE_WRITER]) };
      case "out":
        return { step: "out", to: [...inRegion(TOLD), ...byRole("interieur"), ...far] };
      case "dropped":
        return undefined;
    }
  }
}

export class SystemClock implements ReleaseClock {
  now(): Date {
    return new Date();
  }
}
