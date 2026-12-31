// ============================================================================
// IRIS — qui apprend qu'un moyen s'ouvre, se replie ou se partage (ADR 0062)
//
// Un hôpital de campagne, une morgue mobile ou un abri qui se met à servir une
// opération change ce que chacun peut faire : où évacuer, où transférer, qui
// ravitailler. Le terrain et la logistique du PC FAR l'apprennent, avec celui
// qui tient le site. Les civils n'en savent rien si le moyen est militaire et
// n'est pas partagé ; partagé, ils l'apprennent à ce moment-là.
// ============================================================================

import { Injectable } from "@nestjs/common";
import { farBase } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { MeansStep } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";
import type { MeansKind } from "@/shared/sides";

const PCT_TOLD: readonly Role[] = ["pct_chef", "pct_operations", "pct_logistique"];
const FAR_TOLD: readonly Role[] = ["far_chef", "far_logistique"];
const CIVIL_TOLD: readonly Role[] = ["pco_operations", "pco_logistique"];
/** Un partage s'adresse aux autorités civiles de la région, qui le demandaient. */
const SHARED_WITH: readonly Role[] = ["wali", "pco_secretariat", "pco_operations"];

export interface PlacedMeans {
  kind: MeansKind;
  id: string;
  name: string;
}

@Injectable()
export class MeansNotices {
  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
  ) {}

  tell(step: MeansStep, means: PlacedMeans, incidentId: string, by: string): void {
    const inc = this.domain.findIncident(incidentId);
    if (!inc) return;
    const told = new Set<string>();
    const push = (matricules: readonly string[], about?: string[]) => {
      const to = [...new Set(matricules.map((m) => m.toLowerCase()))].filter((m) => m !== by.toLowerCase() && !told.has(m));
      if (to.length === 0) return;
      for (const m of to) told.add(m);
      this.notices.push(to, {
        kind: "means",
        step,
        means: means.kind,
        meansId: means.id,
        name: means.name,
        incidentId: inc.id,
        byName: accountName(this.users, by),
        ...(about ? { about } : {}),
      });
    };
    const inRegion = (roles: readonly Role[]) => this.users.listByRegion(inc.region, roles).map((u) => u.matricule);
    if (step === "shared") return push(inRegion(SHARED_WITH));
    push(this.users.holdersOf(means.kind, means.id), [means.id]);
    push([...this.seated(inc.id, PCT_TOLD), ...this.seated(farBase(inc), FAR_TOLD)]);
    const open = this.domain.sideOf(means.kind, means.id) !== "military" || inc.shares?.some((s) => s.kind === means.kind && s.id === means.id);
    if (open) push(inRegion(CIVIL_TOLD));
  }

  /** Un site change d'opération : celle qu'il quitte le perd, celle qu'il rejoint le gagne. */
  served(means: PlacedMeans, before: string | undefined, after: string | undefined, by: string): void {
    if ((before || undefined) === (after || undefined)) return;
    if (before) this.tell("folded", means, before, by);
    if (after) this.tell("opened", means, after, by);
  }

  private seated(incidentId: string, roles: readonly Role[]): string[] {
    return this.users
      .listDeployedOn(incidentId)
      .filter((u) => u.roles.some((r) => roles.includes(r as Role)))
      .map((u) => u.matricule);
  }
}
