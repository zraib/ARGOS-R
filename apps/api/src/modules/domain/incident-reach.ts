// ============================================================================
// IRIS — les incidents qu'un compte voit, pour taire le reste (ADR 0032)
//
// Une fiche (personne, véhicule) peut être engagée sur un incident que le
// lecteur ne voit pas : un Commandant Tactique déployé sur un incident lit la
// liste d'une unité dont une partie est engagée ailleurs. La fiche reste
// lisible, mais l'incident se tait (« Une autre opération »). La portée est
// relue à chaque requête : un déploiement qui change se voit tout de suite.
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { DomainService } from "@/modules/domain/domain.service";
import type { VisibilityService } from "@/modules/domain/visibility.service";

/** Ce qu'un incident hors de portée devient dans une réponse. */
export const ELSEWHERE_LABEL = "Une autre opération";

/** Le lecteur voit-il cet incident ? Mémorisé le temps de la requête. */
export function incidentReach(user: AuthUser, domain: DomainService, visibility: VisibilityService): (incidentId: string) => boolean {
  const scope = visibility.scopeOfUser(user.role, user.scope, (kind, id) => domain.regionOfEntity(kind, id));
  const seen = new Map<string, boolean>();
  return (incidentId) => {
    let ok = seen.get(incidentId);
    if (ok === undefined) {
      const inc = domain.findIncident(incidentId);
      ok = inc !== undefined && visibility.canSeeIncident(inc, scope, (x) => domain.entitiesOnIncident(x));
      seen.set(incidentId, ok);
    }
    return ok;
  };
}

/**
 * Un abri (ADR 0036) ou un hôpital de campagne (ADR 0049) tel qu'un lecteur le
 * reçoit : rattaché à un incident qu'il ne voit pas, l'identifiant de l'incident est tu et `incidentElsewhere`
 * le dit. Rend la fiche telle quelle sinon.
 */
export function servingForReader<T extends { incidentId?: string; incidentElsewhere?: boolean }>(entity: T, reach: (incidentId: string) => boolean): T {
  if (!entity.incidentId || reach(entity.incidentId)) return entity;
  const { incidentId: _tu, ...rest } = entity;
  return { ...rest, incidentElsewhere: true } as T;
}
