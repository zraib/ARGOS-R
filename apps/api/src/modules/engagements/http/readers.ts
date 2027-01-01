// ============================================================================
// IRIS — qui lit le registre des engagements, et ce qu'il peut y faire
// ============================================================================

import { Injectable } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignRefusal, assignableSides } from "@/shared/sides";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import type { EngagementsReader } from "@/modules/engagements/application/engagements.service";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

@Injectable()
export class EngagementsReaders {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : ses droits, les incidents qu'il voit (portée relue à chaque requête), l'entité qu'il ne quitte pas. */
  of(user: AuthUser): EngagementsReader {
    // Le Responsable Unité lit la liste de SON unité, résolue côté serveur (sans affectation : personne).
    const only = responsibilityOfRole(user.role) === "unit" ? { kind: "unit" as const, id: user.scope?.unit ?? "" } : undefined;
    const engages = assignableSides(user.role);
    return {
      seesHolder: this.means.readerOf(user).sees,
      mayNotEngage: (kind, id) => {
        const side = this.domain.sideOf(kind, id) ?? "military";
        return engages.includes(side) ? null : assignRefusal(side);
      },
      username: user.username,
      canAssign: holds(user, "assignments:create"),
      canRelease: holds(user, "assignments:update"),
      sees: incidentReach(user, this.domain, this.visibility),
      ...(only ? { only } : {}),
    };
  }
}
