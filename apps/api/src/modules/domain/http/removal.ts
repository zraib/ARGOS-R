// ============================================================================
// IRIS — réponse HTTP d'un retrait d'entité (ADR 0032)
//
// Entité absente : 404. Entité qui tient encore quelque chose : 409, avec la
// liste de ce qu'il reste à faire, en clair. Retirée : `{ ok: true }`.
// ============================================================================

import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import type { RemovalOutcome } from "@/modules/domain/domain.service";

export function removalOutcome(outcome: RemovalOutcome, label: string, id: string): { ok: true } {
  if (outcome.missing) throw new NotFoundException(`${label} introuvable : ${id}`);
  if (outcome.blockers?.length) throw new ConflictException(`Retrait impossible : ${outcome.blockers.join(" ; ")}.`);
  return { ok: true as const };
}

/**
 * Retirer un service ou un article (ADR 0043) : le geste de qui tient
 * l'entité, son responsable (la portée de la route a déjà vérifié que c'est la
 * sienne), ou de l'Administration (`…:archive`). Les cellules logistiques
 * ajoutent et corrigent ; elles ne retirent pas à la place du responsable.
 */
export function assertRemover(user: AuthUser, archive: Permission): void {
  if (responsibilityOfRole(user.role)) return;
  if (user.permissions === "*" || user.permissions.includes(archive)) return;
  throw new ForbiddenException("Retirer revient au responsable de l'entité ou à l'Administration.");
}
