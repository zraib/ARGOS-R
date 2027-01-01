// ============================================================================
// IRIS — ce qu'un compte lit de la vigilance
//
// Une seule règle, pour l'écran et pour le Copilot : les aléas sont publics,
// les moyens, les plans et les opérations suivent les droits de leur registre.
// ============================================================================

import type { AuthUser } from "@/common/types/auth-user";
import type { WatchReader } from "@/modules/anticipation/application/anticipation.service";
import { openSeries } from "@/modules/capacity-history/http/capacity-history.controller";
import type { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import type { MeansViewService } from "@/modules/domain/means-view.service";
import type { VisibilityService } from "@/modules/domain/visibility.service";
import type { Permission } from "@/shared/permissions";

export function watchReader(user: AuthUser, m: { domain: DomainService; visibility: VisibilityService; means: MeansViewService }): WatchReader {
  const can = (p: Permission) => user.permissions === "*" || user.permissions.includes(p);
  const means = m.means.readerOf(user);
  const open = openSeries(user);
  return {
    hospitals: can("hospinet:view"),
    shelters: can("shelters:view"),
    units: can("teams:view"),
    plans: can("plans:view"),
    sees: (kind, id) => means.sees(kind, id),
    reaches: incidentReach(user, m.domain, m.visibility),
    civil: means.civil,
    series: (key) => open(key),
  };
}
