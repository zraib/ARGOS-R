// ============================================================================
// IRIS — qui lit la file, et comment ses refus se disent en HTTP
// ============================================================================

import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { unitAssignmentRefusal } from "@/modules/domain/unit-assignment";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import type { DispatchReader } from "@/modules/dispatch/application/dispatch.service";
import { NeedNotFoundError, NeedOwnerError, NeedStateError, NeedValidationError } from "@/modules/dispatch/domain/needs";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
export async function run<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NeedValidationError) throw new BadRequestException(e.message);
    if (e instanceof NeedNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof NeedStateError) throw new ConflictException(e.message);
    if (e instanceof NeedOwnerError) throw new ForbiddenException(e.message);
    throw e;
  }
}

@Injectable()
export class DispatchReaders {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Le compte : ses droits ici, son rôle d'émetteur, et les incidents qu'il voit (portée relue à chaque requête). */
  of(user: AuthUser): DispatchReader {
    const scope = this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
    const seen = new Map<string, boolean>();
    // L'entité de l'émetteur vient de la portée résolue côté serveur, jamais du corps de la requête.
    const kind = responsibilityOfRole(user.role);
    const entity = kind ? user.scope?.[kind] : undefined;
    const means = this.means.readerOf(user);
    return {
      username: user.username,
      side: means.civil ? "civil" : "military",
      mayNotAssign: (unitId) => unitAssignmentRefusal(user, unitId, this.domain),
      seesUnit: (unitId) => means.sees("unit", unitId),
      issuer: { role: user.role, userId: user.username, ...(entity ? { entity } : {}) },
      rights: {
        canCreate: holds(user, "dispatch:create"),
        canEdit: holds(user, "dispatch:update"),
        canEngage: holds(user, "unit_assignments:create"),
      },
      sees: (incidentId) => {
        let ok = seen.get(incidentId);
        if (ok === undefined) {
          const inc = this.domain.findIncident(incidentId);
          ok = inc !== undefined && this.visibility.canSeeIncident(inc, scope, (x) => this.domain.entitiesOnIncident(x));
          seen.set(incidentId, ok);
        }
        return ok;
      },
    };
  }
}
