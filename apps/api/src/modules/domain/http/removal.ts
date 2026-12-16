// ============================================================================
// IRIS — réponse HTTP d'un retrait d'entité (ADR 0032)
//
// Entité absente : 404. Entité qui tient encore quelque chose : 409, avec la
// liste de ce qu'il reste à faire, en clair. Retirée : `{ ok: true }`.
// ============================================================================

import { ConflictException, NotFoundException } from "@nestjs/common";
import type { RemovalOutcome } from "@/modules/domain/domain.service";

export function removalOutcome(outcome: RemovalOutcome, label: string, id: string): { ok: true } {
  if (outcome.missing) throw new NotFoundException(`${label} introuvable : ${id}`);
  if (outcome.blockers?.length) throw new ConflictException(`Retrait impossible : ${outcome.blockers.join(" ; ")}.`);
  return { ok: true as const };
}
