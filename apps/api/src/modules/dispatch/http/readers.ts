// ============================================================================
// IRIS — qui lit la file, et comment ses refus se disent en HTTP
// ============================================================================

import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission, Role } from "@/shared/permissions";
import { FAR_ROLES, PCT_ROLES, responsibilityOfRole } from "@/shared/responsibilities";
import { unitAssignmentRefusal } from "@/modules/domain/unit-assignment";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import type { ConvoyInput, DispatchReader } from "@/modules/dispatch/application/dispatch.service";
import type { NeedLevel } from "@/modules/dispatch/domain/levels";
import { NeedNotFoundError, NeedOwnerError, NeedStateError, NeedValidationError, type DispatchNeed, type NeedConvoy } from "@/modules/dispatch/domain/needs";
import { TransportService } from "@/modules/transport/application/transport.service";
import { TransportNotFoundError, TransportSideError, TransportStateError, TransportValidationError } from "@/modules/transport/domain/movement";
import { TransportReaders } from "@/modules/transport/http/readers";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/**
 * Le niveau où répond un rôle. L'État-major général se tient au-dessus du PC
 * FAR, avec le COIA ; la Place d'Armes affecte les unités de sa région comme lui.
 */
function levelOf(role: Role): DispatchReader["level"] {
  if (role === "superadmin") return "all";
  const at: Partial<Record<Role, NeedLevel>> = { coia: "coia", strategic: "coia", place_arme: "far", resp_hospital: "hospital" };
  if (at[role]) return at[role] ?? null;
  if (FAR_ROLES.includes(role)) return "far";
  if (PCT_ROLES.includes(role)) return "pct";
  return role === "wali" || role.startsWith("pco_") ? "pco" : null;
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
    private readonly transport: TransportService,
    private readonly convoys: TransportReaders,
  ) {}

  /** Le compte : ses droits ici, son rôle d'émetteur, et les incidents qu'il voit (portée relue à chaque requête). */
  of(user: AuthUser): DispatchReader {
    // L'entité de l'émetteur vient de la portée résolue côté serveur, jamais du corps de la requête.
    const kind = responsibilityOfRole(user.role);
    const entity = kind ? user.scope?.[kind] : undefined;
    const means = this.means.readerOf(user);
    return {
      username: user.username,
      side: means.civil ? "civil" : "military",
      level: levelOf(user.role),
      mayNotAssign: (unitId) => unitAssignmentRefusal(user, unitId, this.domain),
      seesUnit: (unitId) => means.sees("unit", unitId),
      issuer: { role: user.role, userId: user.username, ...(entity ? { entity } : {}) },
      rights: {
        canCreate: holds(user, "dispatch:create"),
        canEdit: holds(user, "dispatch:update"),
        canEngage: holds(user, "unit_assignments:create"),
      },
      sees: incidentReach(user, this.domain, this.visibility),
      sendConvoy: (need, input) => this.sendConvoy(user, need, input),
    };
  }

  /** Le convoi part sous les droits du compte ; ce que les transports refusent, la file le dit dans les mêmes termes. */
  private sendConvoy(user: AuthUser, need: DispatchNeed, input: ConvoyInput): NeedConvoy {
    const reader = this.convoys.of(user);
    if (!reader.canCreate) throw new NeedOwnerError("Inscrire un convoi revient aux cellules qui conduisent les moyens.");
    try {
      const { id, label } = this.transport.send({ ...input, incidentId: need.incidentId }, reader, { needId: need.id, forCivil: need.from === "civil" });
      return { id, label };
    } catch (e) {
      if (e instanceof TransportValidationError) throw new NeedValidationError(e.message);
      if (e instanceof TransportNotFoundError) throw new NeedNotFoundError(e.message);
      if (e instanceof TransportStateError) throw new NeedStateError(e.message);
      if (e instanceof TransportSideError) throw new NeedOwnerError(e.message);
      throw e;
    }
  }
}
