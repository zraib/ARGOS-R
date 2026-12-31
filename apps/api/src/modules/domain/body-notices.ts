// ============================================================================
// IRIS — qui apprend qu'un corps est annoncé, puis reçu (ADR 0070)
//
// Une morgue prépare une place, et confirme quand le corps arrive : son
// responsable est prévenu à l'annonce. Sans responsable, la logistique qui tient
// la fiche du site l'est à sa place. À la réception, celui qui avait annoncé le
// corps sait que la garde a changé de mains. Aucune alerte ne porte de nom.
// ============================================================================

import { Injectable } from "@nestjs/common";
import { farBase } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import type { MortuaryRecord } from "@/modules/domain/domain.types";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { BodyStep } from "@/modules/realtime/realtime.service";

@Injectable()
export class BodyNotices {
  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
  ) {}

  /** Un corps fait route vers cette morgue. */
  announced(rec: MortuaryRecord, by: string): void {
    const holders = this.users.holdersOf("morgue", rec.mid);
    this.tell("announced", rec, holders.length > 0 ? holders : this.logistics(rec), by);
  }

  /** La morgue l'a : ceux qui l'avaient confié le savent. */
  received(rec: MortuaryRecord, by: string): void {
    const sender = rec.custody?.filter((e) => e.step === "transferred").at(-1)?.by;
    this.tell("received", rec, sender ? [sender] : [], by);
  }

  private tell(step: BodyStep, rec: MortuaryRecord, matricules: readonly string[], by: string): void {
    const to = [...new Set(matricules.map((m) => m.toLowerCase()))].filter((m) => m !== by.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, {
      kind: "body",
      step,
      recordId: rec.id,
      reference: rec.reference,
      morgueId: rec.mid,
      morgue: this.domain.findMorgue(rec.mid)?.nom ?? rec.mid,
      from: rec.custody?.filter((e) => e.step === "transferred").at(-1)?.from ?? rec.origin?.label ?? "",
      byName: accountName(this.users, by),
      ...(rec.incidentId ? { incidentId: rec.incidentId } : {}),
      ...(step === "announced" ? { about: [rec.mid] } : rec.origin?.id ? { about: [rec.origin.id] } : {}),
    });
  }

  /** Sans responsable, une morgue est tenue par la logistique de son côté. */
  private logistics(rec: MortuaryRecord): string[] {
    const inc = rec.incidentId ? this.domain.findIncident(rec.incidentId) : undefined;
    if (this.domain.sideOf("morgue", rec.mid) === "military") {
      if (!inc) return [];
      const seated = (id: string, role: string) => this.users.listDeployedOn(id).filter((u) => u.roles.some((r) => r === role)).map((u) => u.matricule);
      return [...seated(inc.id, "pct_logistique"), ...seated(farBase(inc), "far_logistique")];
    }
    const region = this.domain.regionOfEntity("morgue", rec.mid) ?? inc?.region;
    return region ? this.users.listByRegion(region, ["pco_logistique"]).map((u) => u.matricule) : [];
  }
}
