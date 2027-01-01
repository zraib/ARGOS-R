// ============================================================================
// IRIS — qui lit et conduit les convois, et comment leurs refus se disent en HTTP
// ============================================================================

import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { assignableSides } from "@/shared/sides";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { EngagementsService } from "@/modules/engagements/application/engagements.service";
import { EngagementConflictError, EngagementForbiddenError, EngagementNotFoundError, EngagementValidationError } from "@/modules/engagements/domain/engagements";
import { EngagementsReaders } from "@/modules/engagements/http/readers";
import type { TransportReader } from "@/modules/transport/application/transport.service";
import { TransportNotFoundError, TransportSideError, TransportStateError, TransportValidationError, type TransportLoad } from "@/modules/transport/domain/movement";
import type { LoadRequest } from "@/modules/transport/ports/transport.ports";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
export async function run<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw refusal(e);
  }
}

/** Un refus des convois, tel que HTTP le dit ; une autre erreur reste ce qu'elle est. */
export function refusal(e: unknown): unknown {
  if (e instanceof TransportValidationError) return new BadRequestException(e.message);
  if (e instanceof TransportNotFoundError) return new NotFoundException(e.message);
  if (e instanceof TransportStateError) return new ConflictException(e.message);
  if (e instanceof TransportSideError) return new ForbiddenException(e.message);
  return e;
}

@Injectable()
export class TransportReaders {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
    private readonly engagements: EngagementsService,
    private readonly engagers: EngagementsReaders,
  ) {}

  /** Le compte : ses droits ici, et les incidents qu'il voit (portée relue à chaque requête). */
  of(user: AuthUser): TransportReader {
    const means = this.means.readerOf(user);
    return {
      side: means.civil ? "civil" : "military",
      seesHolder: means.sees,
      username: user.username,
      canCreate: holds(user, "dispatch:create"),
      canEdit: holds(user, "dispatch:update"),
      seesFleet: holds(user, "equipment:view"),
      sees: incidentReach(user, this.domain, this.visibility),
      conducts: (side) => assignableSides(user.role).includes(side),
      mask: (text) => means.mask(text),
      takeStock: (request) => this.takeStock(user, request),
    };
  }

  /** Le parc ne s'ouvre qu'à celui qui affecte ses moyens, et refuse dans ses propres termes. */
  private takeStock(user: AuthUser, { incidentId, mission, items }: LoadRequest): TransportLoad[] {
    const reader = this.engagers.of(user);
    if (!reader.canAssign) throw new TransportSideError("Prendre du matériel dans un parc revient à ceux qui affectent les moyens : PC FAR, COIA, Place d'Armes, PC opérationnel.");
    const lots = (Array.isArray(items) ? items : []).map((i: { id?: unknown; qty?: unknown }) => ({ kind: "stock", id: i?.id, qty: i?.qty }));
    try {
      return this.engagements
        .take({ incidentId, mission, items: lots }, reader)
        .map((e) => ({ engagementId: e.id, itemId: e.resourceId, label: e.label, qty: e.qty, unitId: e.holderId, unitName: e.holderName }));
    } catch (e) {
      if (e instanceof EngagementValidationError) throw new TransportValidationError(e.message);
      if (e instanceof EngagementNotFoundError) throw new TransportNotFoundError(e.message);
      if (e instanceof EngagementConflictError) throw new TransportStateError(e.message);
      if (e instanceof EngagementForbiddenError) throw new TransportSideError(e.message);
      throw e;
    }
  }
}
