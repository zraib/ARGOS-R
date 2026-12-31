// ============================================================================
// IRIS — les lignes du fil des événements qu'un compte lit (ADR 0076)
//
// Le fil suit la portée de chacun, comme les incidents :
//   - une ligne sur un incident se lit avec cet incident ;
//   - une ligne sur un moyen seul (un compte rendu) se lit par ceux qui
//     conduisent l'opération qu'il sert, et par celui qui en répond ;
//   - le reste (niveau d'alerte, plan ORSEC) est national : tous le lisent.
// Un civil ne lit pas en plus les lignes qui parlent d'un moyen militaire que
// le PC FAR ne lui a pas montré.
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { DomainService } from "@/modules/domain/domain.service";
import type { FeedItem } from "@/modules/domain/domain.types";
import type { MeansViewService } from "@/modules/domain/means-view.service";
import type { VisibilityService } from "@/modules/domain/visibility.service";
import { incidentReach } from "@/modules/domain/incident-reach";

export function feedReach(user: AuthUser, domain: DomainService, visibility: VisibilityService, means: MeansViewService): (line: FeedItem) => boolean {
  const scope = visibility.scopeOfUser(user.role, user.scope, (kind, id) => domain.regionOfEntity(kind, id));
  const reach = incidentReach(user, domain, visibility);
  const reader = means.readerOf(user);
  const concerned = ({ incidentId, about }: FeedItem): boolean => {
    if (scope.kind === "global") return true;
    if (incidentId) return reach(incidentId);
    if (!about) return true;
    if (scope.kind === "entity") return scope.entities.includes(about.id);
    return domain.operationsOf(about.kind, about.id).some(reach) || (scope.kind === "region" && domain.regionOfEntity(about.kind, about.id) === scope.region);
  };
  return (line) => concerned(line) && means.readsFeed(line, reader);
}
