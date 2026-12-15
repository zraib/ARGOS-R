// ============================================================================
// ARGOS — compte des unités par statut
//
// Le statut d'une unité est tenu par le serveur : il suit les ordres (accepté :
// en alerte ; en route : déployée ; terminé, refusé ou annulé : prête) et son
// responsable peut le corriger. Chaque écran compte sur ce seul statut, avec la
// règle du tableau ORSEC. Module pur.
// ============================================================================

import type { Unit } from "@/lib/types";

/** Unités prêtes (disponibles), en alerte et déployées (engagées). */
export function unitCounts(units: readonly Pick<Unit, "dispo">[]): Record<Unit["dispo"], number> {
  const counts: Record<Unit["dispo"], number> = { ready: 0, standby: 0, deployed: 0 };
  for (const u of units) counts[u.dispo] += 1;
  return counts;
}
