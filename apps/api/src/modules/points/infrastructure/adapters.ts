// ============================================================================
// IRIS — adaptateurs des points d'opération vers le reste de l'API
// ============================================================================

import { farActive } from "@/modules/domain/command.rules";
import type { DomainService } from "@/modules/domain/domain.service";
import type { MilitaryLosses } from "@/modules/domain/domain.types";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { PointAudience, PointDesk, SituationPoint } from "@/modules/points/domain/points";
import type { PointIncidents, PointsClock, PointsDirectory, PointsEvents } from "@/modules/points/ports/points.ports";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { tollOf } from "@/shared/casualties";
import type { Role } from "@/shared/permissions";

/** Les pertes militaires, sous leurs propres clés : jamais mêlées au bilan. */
function soldiers(l: MilitaryLosses | undefined): Record<string, number> {
  const rows = [["military_dead", l?.dead], ["military_injured", l?.injured], ["military_missing", l?.missing]] as const;
  return Object.fromEntries(rows.flatMap(([k, n]) => (n ? [[k, n]] : [])));
}

export class DomainPointIncidents implements PointIncidents {
  constructor(private readonly domain: DomainService) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && inc.st !== "closed" && !inc.archived;
  }

  desk(incidentId: string): PointDesk {
    const inc = this.domain.findIncident(incidentId);
    return inc && farActive(inc) ? "far" : "pco";
  }

  figures(incidentId: string, audience: PointAudience, desk: PointDesk): Record<string, number> {
    const inc = this.domain.findIncident(incidentId);
    if (!inc) return {};
    const { total: _total, ...toll } = tollOf(inc.type, inc.casualties);
    const serving = new Set(this.domain.entitiesOnIncident(incidentId));
    const sheltered = this.domain
      .listShelters()
      .filter((s) => serving.has(s.id))
      .reduce((n, s) => n + s.occupants, 0);
    return {
      ...Object.fromEntries(Object.entries(toll).filter(([, n]) => n > 0)),
      ...(sheltered > 0 ? { sheltered } : {}),
      // Pour le COIA : les unités engagées. Les civils relisent ce que leur PC lui
      // écrit : il n'y compte que les leurs, et tait les pertes militaires.
      ...(audience === "coia" && desk === "far" ? soldiers(inc.militaryLosses) : {}),
      ...(audience === "coia" ? { units: this.domain.listUnits().filter((u) => serving.has(u.id) && (desk === "far" || this.domain.sideOf("unit", u.id) === "civil")).length } : {}),
    };
  }

  hiddenMeansIn(incidentId: string, text: string): string | undefined {
    const shared = new Set((this.domain.findIncident(incidentId)?.shares ?? []).map((s) => `${s.kind}:${s.id}`));
    return this.domain
      .listMeansNames()
      .filter((m) => m.nom.length > 3 && !shared.has(`${m.kind}:${m.id}`) && this.domain.sideOf(m.kind, m.id) !== "civil")
      .find((m) => text.includes(m.nom))?.nom;
  }

  note(incidentId: string, line: string): void {
    this.domain.pushFeed(line, "bg-blue-500", incidentId);
  }
}

export class UsersDirectory implements PointsDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

/** Les autorités civiles d'une région qui suivent l'opération, avec le Ministère de l'Intérieur. */
const CIVIL_READERS: readonly Role[] = ["wali", "pco_secretariat", "pco_operations", "pco_communication"];

export class AccountPointsEvents implements PointsEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  published(point: SituationPoint): void {
    const inc = this.domain.findIncident(point.incidentId);
    const readers = point.audience === "coia" ? this.users.listByRole("coia") : [...this.users.listByRole("interieur"), ...(inc ? this.users.listByRegion(inc.region, CIVIL_READERS) : [])];
    const to = [...new Set(readers.map((u) => u.matricule.toLowerCase()))].filter((m) => m !== point.by.toLowerCase());
    if (to.length > 0) {
      this.notices.push(to, { kind: "point", pointId: point.id, incidentId: point.incidentId, titre: inc?.titre ?? point.incidentId, audience: point.audience, state: point.state, ...(point.desk ? { desk: point.desk } : {}), byName: point.byName });
    }
    this.realtime?.emit({ kind: "reports" });
  }
}

export class SystemClock implements PointsClock {
  now(): Date {
    return new Date();
  }
}
