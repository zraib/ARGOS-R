// ============================================================================
// IRIS — adaptateur HTTP de l'anticipation
//
// Les aléas sont des données publiques : quiconque suit la sismologie les lit
// (`seismic:view`). Les moyens, les plans et les opérations qu'ils menacent
// suivent, eux, les droits de chaque registre : une part fermée est absente de
// la réponse, et un compte civil ne lit aucun moyen militaire non partagé.
// ============================================================================

import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import {
  AnticipationService,
  WatchNotFoundError,
  type ProjectionsView,
  type QuakeImpactView,
  type QuakesView,
  type RegionForecastView,
  type WatchReader,
  type WatchView,
} from "@/modules/anticipation/application/anticipation.service";
import { RegionQuery } from "@/modules/anticipation/http/dto";
import { openSeries } from "@/modules/capacity-history/http/capacity-history.controller";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import type { Permission } from "@/shared/permissions";

@ApiTags("anticipation")
@ApiBearerAuth()
@Controller("anticipation")
export class AnticipationController {
  constructor(
    private readonly anticipation: AnticipationService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get("watch")
  @RequirePermission("seismic:view")
  @ApiReturns("WatchView")
  @ApiOperation({ summary: "Tableau de vigilance : sept aléas, douze régions, sept jours — le niveau, la mesure qui le donne, les moyens et les plans de la région (selon les droits du compte), ce qui manque et ce qui a changé" })
  watch(@CurrentUser() user: AuthUser): Promise<WatchView> {
    return this.anticipation.watch(this.reader(user));
  }

  @Get("forecast")
  @RequirePermission("seismic:view")
  @ApiReturns("RegionForecastView")
  @ApiOperation({ summary: "Prévision d'une région, province par province et oued par oued, avec les seuils" })
  forecast(@Query() query: RegionQuery): Promise<RegionForecastView> {
    return found(this.anticipation.forecast(query.region));
  }

  @Get("projections")
  @RequirePermission("seismic:view")
  @ApiReturns("ProjectionsView")
  @ApiOperation({ summary: "Où vont les lits, la réanimation, les abris et les morgues au rythme des douze dernières heures — chaque série selon les droits du compte" })
  projections(@CurrentUser() user: AuthUser): ProjectionsView {
    return this.anticipation.projections(this.reader(user));
  }

  @Get("quakes")
  @RequirePermission("seismic:view")
  @ApiReturns("QuakesView")
  @ApiOperation({ summary: "Séismes du Maroc et de ses abords sur trente jours, avec le chef-lieu le plus proche et l'intensité qui y est estimée" })
  quakes(): Promise<QuakesView> {
    return this.anticipation.quakes();
  }

  @Get("quakes/:id")
  @RequirePermission("seismic:view")
  @ApiReturns("QuakeImpactView")
  @ApiOperation({ summary: "Ce qu'un séisme a pu toucher (provinces, moyens lisibles par le compte, opérations proches) et la probabilité de répliques" })
  impact(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<QuakeImpactView> {
    return found(this.anticipation.impact(id, this.reader(user)));
  }

  private reader(user: AuthUser): WatchReader {
    const can = (p: Permission) => user.permissions === "*" || user.permissions.includes(p);
    const means = this.means.readerOf(user);
    const open = openSeries(user);
    return {
      hospitals: can("hospinet:view"),
      shelters: can("shelters:view"),
      units: can("teams:view"),
      plans: can("plans:view"),
      sees: (kind, id) => means.sees(kind, id),
      reaches: incidentReach(user, this.domain, this.visibility),
      civil: means.civil,
      series: (key) => open(key),
    };
  }
}

async function found<T>(answer: Promise<T>): Promise<T> {
  try {
    return await answer;
  } catch (e) {
    if (e instanceof WatchNotFoundError) throw new NotFoundException(e.message);
    throw e;
  }
}
