// ============================================================================
// IRIS — adaptateur HTTP des relevés de capacité
//
// La route est ouverte à tout compte connecté : c'est son CONTENU qui suit les
// droits, série par série, comme le catalogue. Une série fermée est absente de
// la réponse. Un Responsable Unité lit la liste nominative de sa seule unité :
// il ne reçoit pas le total du personnel de la station.
// ============================================================================

import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { SelfService } from "@/common/decorators/self-service.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { CapacityHistoryService, type CapacityHistoryView } from "@/modules/capacity-history/application/capacity-history.service";
import type { ReadingKey } from "@/modules/capacity-history/domain/readings";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { HistoryQuery } from "@/modules/capacity-history/http/dto";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";

/** Série → permission de lecture du registre dont elle vient. */
export const READING_PERMISSION = {
  beds: "hospinet:view",
  icu: "hospinet:view",
  field: "hospinet:view",
  shelters: "shelters:view",
  morgues: "morgue:view",
  units: "teams:view",
  people: "personnel:view",
  vehicles: "equipment:view",
} as const satisfies Record<ReadingKey, Permission>;

/** Les séries qu'un compte peut lire. */
export function openSeries(user: Pick<AuthUser, "role" | "permissions">): (key: ReadingKey) => boolean {
  const { permissions } = user;
  const confined = responsibilityOfRole(user.role) === "unit";
  return (key) => !(key === "people" && confined) && (permissions === "*" || permissions.includes(READING_PERMISSION[key]));
}

@ApiTags("capacity")
@ApiBearerAuth()
@Controller("capacity")
export class CapacityHistoryController {
  constructor(
    private readonly history: CapacityHistoryService,
    private readonly means: MeansViewService,
  ) {}

  @Get("history")
  @ApiReturns("CapacityHistoryView")
  @SelfService()
  @ApiOperation({ summary: "Relevés de capacité de la station (lits, abris, morgues, unités, personnel, véhicules) sur une durée — chaque série selon les droits du compte ; une série fermée est absente ; un compte civil ne reçoit que la part des moyens civils" })
  view(@Query() query: HistoryQuery, @CurrentUser() user: AuthUser): CapacityHistoryView {
    return this.history.view(query.hours, openSeries(user), this.means.isCivil(user));
  }
}
