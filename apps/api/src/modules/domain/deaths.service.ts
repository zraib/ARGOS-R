// ============================================================================
// IRIS — un établissement annonce un décès (ADR 0070)
//
// La même règle pour un hôpital et pour un hôpital de campagne : le corps part
// vers une morgue, qui l'apprend ; si la personne vient d'une opération que le
// compte voit, elle compte dans son bilan. Un civil ne compte pas les pertes
// militaires, et ne désigne pas une fiche qu'il ne lit pas.
// ============================================================================

import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import { BodyNotices } from "@/modules/domain/body-notices";
import { DomainService } from "@/modules/domain/domain.service";
import type { BodyOrigin, DeathInput, MortuaryRecord } from "@/modules/domain/domain.types";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";

/** Celui qui annonce : son compte, son côté, ce qu'il voit. */
export interface DeathTeller {
  username: string;
  civil: boolean;
  reaches(incidentId: string): boolean;
  sees(kind: "morgue", id: string): boolean;
}

@Injectable()
export class DeathsService {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
    private readonly notices: BodyNotices,
  ) {}

  declare(origin: BodyOrigin, input: DeathInput, user: AuthUser): MortuaryRecord {
    const civil = this.means.isCivil(user);
    const reader = this.means.readerOf(user);
    if (input.military && civil) throw new ForbiddenException("Les pertes militaires se comptent du côté militaire.");
    return this.record(origin, input, {
      username: user.username,
      civil,
      reaches: incidentReach(user, this.domain, this.visibility),
      sees: (kind, id) => reader.sees(kind, id),
    });
  }

  record(origin: BodyOrigin, input: DeathInput, { username, civil, reaches, sees }: DeathTeller): MortuaryRecord {
    if (input.incidentId && !reaches(input.incidentId)) throw new NotFoundException(`Incident inconnu : ${input.incidentId}`);
    if (input.victimId && civil && this.domain.listVictims(input.incidentId ?? "").some((v) => v.id === input.victimId && v.military)) {
      throw new NotFoundException(`Victime introuvable : ${input.victimId}`);
    }
    if (!sees("morgue", input.mid)) throw new NotFoundException(`Site mortuaire introuvable : ${input.mid}`);
    const res = this.domain.declareDeath(origin, input, username);
    if (res.missing === "morgue") throw new NotFoundException(`Site mortuaire introuvable : ${input.mid}`);
    if (res.missing) throw new NotFoundException(res.missing === "victim" ? `Victime introuvable : ${input.victimId}` : `Incident inconnu : ${input.incidentId}`);
    if (!res.record) throw new ConflictException(res.error);
    this.notices.announced(res.record, username);
    return res.record;
  }
}
