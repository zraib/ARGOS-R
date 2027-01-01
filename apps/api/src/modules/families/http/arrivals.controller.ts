// ============================================================================
// IRIS — adaptateur HTTP des arrivées annoncées à un abri (ADR 0092)
//
// Ceux qui évaluent les bâtiments (`damage:update`) orientent leurs habitants
// vers un abri qu'ils voient. Ceux qui tiennent l'abri les inscrivent
// (`/shelters/:id/families`) ou disent qu'ils ne viennent plus.
// ============================================================================

import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { ArrivalsService, type ArrivalsReader, type ArrivalsView } from "@/modules/families/application/arrivals.service";
import { NewArrivalDto } from "@/modules/families/http/dto";
import { run } from "@/modules/families/http/errors";
import { responsibilityOfRole } from "@/shared/responsibilities";

@ApiTags("shelters")
@ApiBearerAuth()
@Controller("arrivals")
export class ArrivalsController {
  constructor(
    private readonly arrivals: ArrivalsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("ArrivalsView")
  @RequirePermission("shelters:view")
  @ApiOperation({ summary: "Les personnes que le terrain envoie aux abris, pour les opérations que le compte voit" })
  list(@CurrentUser() user: AuthUser): ArrivalsView {
    return this.arrivals.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("ArrivalsView", { status: 201 })
  @RequirePermission("damage:update", "dispatch:update")
  @ApiOperation({ summary: "Orienter des familles vers un abri", description: "Ceux qui relèvent les dommages, et ceux qui répondent aux demandes. L'abri est prévenu ; ses places sont retenues jusqu'à leur arrivée." })
  @ApiResponse({ status: 409, description: "L'abri n'a pas assez de places, celles qu'il attend comprises." })
  announce(@Body() dto: NewArrivalDto, @CurrentUser() user: AuthUser): ArrivalsView {
    return run(() => this.arrivals.announce(dto, this.readerOf(user)));
  }

  @Post(":id/close")
  @HttpCode(200)
  @ApiReturns("ArrivalsView")
  @RequirePermission("shelters:view")
  @ApiOperation({ summary: "Dire que ceux qui manquent ne viendront plus", description: "Ceux qui tiennent l'abri, ou ceux qui orientent les familles." })
  close(@Param("id") id: string, @CurrentUser() user: AuthUser): ArrivalsView {
    return run(() => this.arrivals.close(id, this.readerOf(user)));
  }

  private readerOf(user: AuthUser): ArrivalsReader {
    const means = this.means.readerOf(user);
    const may = (p: "damage:update" | "dispatch:update" | "shelters:update") => user.permissions === "*" || user.permissions.includes(p);
    return {
      username: user.username,
      mayAnnounce: may("damage:update") || may("dispatch:update"),
      reaches: incidentReach(user, this.domain, this.visibility),
      seesShelter: (id) => means.sees("shelter", id),
      keepsShelter: (id) => may("shelters:update") && (responsibilityOfRole(user.role) ? user.scope?.shelter === id : this.means.maintains(user, this.means.sideOf("shelter", id))),
    };
  }
}
