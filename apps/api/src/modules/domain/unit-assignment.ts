// ============================================================================
// IRIS — qui affecte quelle unité à un incident (réponse 49 du commandement)
//
// Trois questions, dans l'ordre : le droit de la matrice (`unit_assignments`),
// le côté de l'unité (`shared/sides.ts`), et, pour la Place d'Armes, sa région :
// elle met à la disposition du PC FAR SES unités, pas celles du voisin.
// Ordre d'affectation, besoin servi, unité nommée sur une fiche : la même règle.
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import { assignRefusal, assignableSides, type Side } from "@/shared/sides";

/** Ce que la règle demande au domaine. */
export interface UnitFacts {
  sideOf(kind: "unit", id: string): Side | undefined;
  regionOfEntity(kind: "unit", id: string): string | undefined;
}

/** Pourquoi ce compte n'affecte pas cette unité ; `null` s'il le peut. */
export function unitAssignmentRefusal(user: AuthUser, unitId: string, facts: UnitFacts): string | null {
  // Une unité dont le côté n'est pas connu est tenue pour militaire.
  const side = facts.sideOf("unit", unitId) ?? "military";
  const holds = user.permissions === "*" || user.permissions.includes("unit_assignments:create");
  if (!holds || !assignableSides(user.role).includes(side)) return assignRefusal(side);
  if (user.role === "place_arme") {
    const region = facts.regionOfEntity("unit", unitId);
    if (region && region !== user.scope?.region) return "La Place d'Armes affecte les unités de sa région : pour celle-ci, adressez-vous au COIA ou au PC FAR.";
  }
  return null;
}
