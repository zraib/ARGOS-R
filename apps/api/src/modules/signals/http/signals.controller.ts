// ============================================================================
// IRIS — adaptateur HTTP des signalements
//
// Signaler : `signals:create`. Confirmer, rattacher, écarter : `signals:update`.
// Chacun lit les siens ; au-delà, un compte lit ceux du territoire qu'il
// couvre : le pays, sa région, ou la région de l'opération où il est déployé.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { SignalsService, type SignalsBoardView, type SignalsReader } from "@/modules/signals/application/signals.service";
import { SignalNotFoundError, SignalStateError, SignalValidationError, type Signal } from "@/modules/signals/domain/signals";
import { AttachSignalDto, ConfirmSignalDto, NewSignalDto, RejectSignalDto } from "@/modules/signals/http/dto";
import type { Permission } from "@/shared/permissions";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof SignalValidationError) throw new BadRequestException(e.message);
    if (e instanceof SignalNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof SignalStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("signals")
@ApiBearerAuth()
@Controller("signals")
export class SignalsController {
  constructor(
    private readonly signals: SignalsService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("SignalsBoardView")
  @RequirePermission("signals:view")
  @ApiOperation({ summary: "Signalements du compte et de son territoire : ceux à trancher d'abord" })
  board(@CurrentUser() user: AuthUser): SignalsBoardView {
    return this.signals.view(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("SignalView", { status: 201 })
  @RequirePermission("signals:create")
  @ApiOperation({
    summary: "Signaler un événement à confirmer",
    description: "Le COIA, l'état-major général, le Ministère de l'Intérieur, la Cellule opérations du PC opérationnel et le PC FAR de la région en sont alertés.",
  })
  @ApiResponse({ status: 403, description: "Compte régional : le lieu est hors de sa région." })
  send(@Body() dto: NewSignalDto, @CurrentUser() user: AuthUser) {
    const scope = this.scopeOf(user);
    if (scope.kind === "region" && scope.region !== dto.region) {
      throw new ForbiddenException(`Votre poste tient la région ${scope.region || "—"} : un événement en ${dto.region} relève du sien.`);
    }
    return run(() => this.signals.send(dto, user));
  }

  @Post(":id/confirmation")
  @HttpCode(200)
  @ApiReturns("SignalView")
  @RequirePermission("signals:update")
  @ApiOperation({ summary: "Confirmer : le signalement devient un incident, avec son canal et ses alertes" })
  @ApiResponse({ status: 409, description: "Déjà tranché, ou signalé par ce même compte." })
  confirm(@Param("id") id: string, @Body() dto: ConfirmSignalDto, @CurrentUser() user: AuthUser) {
    this.assertSees(id, user);
    return run(() => this.signals.confirm(id, dto, user));
  }

  @Post(":id/attachment")
  @HttpCode(200)
  @ApiReturns("SignalView")
  @RequirePermission("signals:update")
  @ApiOperation({ summary: "Rattacher à un incident déjà ouvert : c'est le même événement" })
  @ApiResponse({ status: 409, description: "Déjà tranché, ou l'incident n'est pas ouvert." })
  attach(@Param("id") id: string, @Body() dto: AttachSignalDto, @CurrentUser() user: AuthUser) {
    this.assertSees(id, user);
    return run(() => this.signals.attach(id, dto.incidentId, dto.note, user));
  }

  @Post(":id/rejection")
  @HttpCode(200)
  @ApiReturns("SignalView")
  @RequirePermission("signals:update")
  @ApiOperation({ summary: "Écarter, avec la raison que lira celui qui a signalé" })
  reject(@Param("id") id: string, @Body() dto: RejectSignalDto, @CurrentUser() user: AuthUser) {
    this.assertSees(id, user);
    return run(() => this.signals.reject(id, dto.note, user));
  }

  private assertSees(id: string, user: AuthUser): void {
    if (!this.signals.find(id, this.readerOf(user))) throw new NotFoundException(`Signalement inconnu : ${id}`);
  }

  private scopeOf(user: AuthUser) {
    return this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
  }

  private readerOf(user: AuthUser): SignalsReader {
    const scope = this.scopeOf(user);
    const me = user.username.toLowerCase();
    const region = scope.kind === "region" ? scope.region : scope.kind === "incident" && scope.incidentId ? this.domain.findIncident(scope.incidentId)?.region : undefined;
    const means = this.means.readerOf(user);
    // Un civil ne lit pas un signalement qui nomme un moyen militaire qu'il ne voit pas (ADR 0041).
    const quiet = (s: Signal) => means.civil && means.cites(`${s.title} ${s.desc} ${s.decision?.note ?? ""}`);
    return {
      sees: (s) => s.by.toLowerCase() === me || ((scope.kind === "global" || (!!region && s.region === region)) && !quiet(s)),
      canSend: holds(user, "signals:create"),
      canDecide: holds(user, "signals:update"),
    };
  }
}
