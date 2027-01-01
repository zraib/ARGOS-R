// ============================================================================
// IRIS — qui agit sur un bon, et ce qu'un refus devient en HTTP
//
// Partagé par les deux portes d'entrée d'un bon : le registre des bons, et la
// fiche de dommage qui en appelle un (ADR 0095).
// ============================================================================

import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { OrderActor } from "@/modules/orders/application/order.service";
import { OrderNotFoundError, OrderOverlapError, OrderRightError, OrderTransitionError, OrderValidationError } from "@/modules/orders/domain/order-errors";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignableSides } from "@/shared/sides";

/**
 * Traduit une erreur de domaine en réponse HTTP. Point unique de conversion :
 * le domaine reste ignorant du protocole.
 */
export function orderError(err: unknown): never {
  if (err instanceof OrderNotFoundError) throw new NotFoundException(err.message);
  if (err instanceof OrderTransitionError || err instanceof OrderOverlapError) throw new ConflictException(err.message);
  if (err instanceof OrderRightError) throw new ForbiddenException(err.message);
  if (err instanceof OrderValidationError) throw new BadRequestException(err.message);
  throw err;
}

/** La logistique d'un côté, ou le responsable d'une unité ou de son parc, qui ne suit que la sienne. */
export function orderActorOf(user: AuthUser): OrderActor {
  const kind = responsibilityOfRole(user.role);
  if (kind) return { username: user.username, desk: "unit", unitId: user.scope?.[kind] };
  return { username: user.username, desk: "logistics", sides: assignableSides(user.role) };
}
