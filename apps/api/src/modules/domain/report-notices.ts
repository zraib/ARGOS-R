// ============================================================================
// IRIS — à qui arrive le compte rendu d'un responsable (réponse 64, ADR 0047)
//
// Une entité militaire rend compte au PC tactique et au PC FAR de l'opération
// qu'elle sert, tous les deux à la fois. Une entité civile rend compte au PC
// opérationnel. Sans opération, un compte rendu ordinaire se range dans le
// registre ; tendu ou débordé, il alerte l'autorité de la région.
// ============================================================================

import { Injectable, Optional } from "@nestjs/common";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { farBase } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import type { Sitrep } from "@/modules/domain/domain.types";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";

const PCT_READERS: readonly Role[] = ["pct_chef", "pct_operations"];
const FAR_READERS: readonly Role[] = ["far_chef", "far_operations"];
const PCO_READERS: readonly Role[] = ["pco_secretariat", "pco_operations"];

@Injectable()
export class ReportNotices {
  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  published(report: Sitrep): void {
    const to = [...new Set(this.readers(report))].filter((m) => m !== report.author.toLowerCase());
    if (to.length > 0) {
      this.notices.push(to, {
        kind: "sitrep",
        sitrepId: report.id,
        nom: this.domain.reporterName(report),
        state: report.state,
        byName: accountName(this.users, report.author),
        ...(report.incidentIds?.[0] ? { incidentId: report.incidentIds[0] } : {}),
        ...(report.needs ? { note: report.needs } : {}),
      });
    }
    this.realtime?.emit({ kind: "reports" });
  }

  private readers(report: Sitrep): string[] {
    const military = this.domain.sideOf(report.entityKind, report.entityId) === "military";
    const operations = (report.incidentIds ?? []).flatMap((id) => this.domain.findIncident(id) ?? []);
    const found = operations.flatMap((inc) =>
      military ? [...this.seated(inc.id, PCT_READERS), ...this.seated(farBase(inc), FAR_READERS)] : this.inRegion(inc.region, PCO_READERS),
    );
    if (found.length > 0 || report.state === "nominal") return found;
    return this.inRegion(this.domain.regionOfEntity(report.entityKind, report.entityId), military ? ["place_arme"] : PCO_READERS);
  }

  private seated(incidentId: string, roles: readonly Role[]): string[] {
    return this.users
      .listDeployedOn(incidentId)
      .filter((u) => u.roles.some((r) => roles.includes(r as Role)))
      .map((u) => u.matricule.toLowerCase());
  }

  private inRegion(region: string | undefined, roles: readonly Role[]): string[] {
    return region ? this.users.listByRegion(region, roles).map((u) => u.matricule.toLowerCase()) : [];
  }
}
