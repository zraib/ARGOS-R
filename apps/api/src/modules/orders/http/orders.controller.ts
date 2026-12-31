// ============================================================================
// ARGOS — adaptateur HTTP des bons de travail
//
// Rôle unique (SRP) : traduire HTTP ↔ cas d'usage. Il valide la forme (DTO),
// appelle `OrderService`, et convertit les erreurs de DOMAINE en codes HTTP.
// Aucune règle métier ici : si une condition d'acceptation se décide dans ce
// fichier, c'est qu'elle est à la mauvaise place.
//
// Le RBAC reste appliqué côté serveur (`@RequirePermission`, default-deny) et
// les mutations sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { OrderService, type OrderActor } from "@/modules/orders/application/order.service";
import {
  OrderNotFoundError,
  OrderRightError,
  OrderTransitionError,
  OrderValidationError,
} from "@/modules/orders/domain/order-errors";
import { isOrderPriority, isOrderStatus, ORDER_PRIORITIES, ORDER_STATUSES, type OrderSnapshot } from "@/modules/orders/domain/order";
import type { OrderQuery } from "@/modules/orders/ports/order-repository.port";
import {
  AmendOrderDto,
  AssignOrderDto,
  CancelOrderDto,
  ChangeOrderStatusDto,
  CreateOrderDto,
} from "@/modules/orders/http/dto";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignableSides } from "@/shared/sides";

/** Un bon tel qu'il est servi : l'opération que le lecteur ne voit pas se tait. */
export interface OrderView extends Omit<OrderSnapshot, "lateAlertedAt"> {
  incidentElsewhere?: boolean;
}

/**
 * Traduit une erreur de domaine en réponse HTTP. Point unique de conversion :
 * le domaine reste ignorant du protocole.
 */
function toHttp(err: unknown): never {
  if (err instanceof OrderNotFoundError) throw new NotFoundException(err.message);
  if (err instanceof OrderTransitionError) throw new ConflictException(err.message);
  if (err instanceof OrderRightError) throw new ForbiddenException(err.message);
  if (err instanceof OrderValidationError) throw new BadRequestException(err.message);
  throw err;
}

/** La logistique d'un côté, ou le responsable d'une unité ou de son parc, qui ne suit que la sienne. */
function actorOf(user: AuthUser): OrderActor {
  const kind = responsibilityOfRole(user.role);
  if (kind) return { username: user.username, desk: "unit", unitId: user.scope?.[kind] };
  return { username: user.username, desk: "logistics", sides: assignableSides(user.role) };
}

const FORBIDDEN = { status: 403, description: "Ce pas revient à la logistique, ou cette unité n'est pas de votre côté." } as const;
const CONFLICT = { status: 409, description: "Le bon n'en est plus là." } as const;

@ApiTags("orders")
@ApiBearerAuth()
@Controller("orders")
export class OrdersController {
  constructor(
    private readonly orders: OrderService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  @Get()
  @ApiReturns("OrderView", { array: true })
  @RequirePermission("workorders:view")
  @ApiOperation({ summary: "Les bons de travail que ce compte suit (filtrables)", description: "La logistique lit ceux des unités de son côté ; un responsable, ceux de son unité." })
  @ApiQuery({ name: "status", required: false, enum: ORDER_STATUSES })
  @ApiQuery({ name: "priority", required: false, enum: ORDER_PRIORITIES })
  @ApiQuery({ name: "unitId", required: false })
  @ApiQuery({ name: "incidentId", required: false })
  async list(
    @CurrentUser() user: AuthUser,
    @Query("status") status?: string,
    @Query("priority") priority?: string,
    @Query("unitId") unitId?: string,
    @Query("incidentId") incidentId?: string,
  ): Promise<OrderView[]> {
    const query: OrderQuery = {};
    if (status !== undefined) {
      if (!isOrderStatus(status)) throw new BadRequestException(`Statut inconnu : ${status}`);
      query.status = status;
    }
    if (priority !== undefined) {
      if (!isOrderPriority(priority)) throw new BadRequestException(`Priorité inconnue : ${priority}`);
      query.priority = priority;
    }
    if (unitId !== undefined) query.unitId = unitId;
    const reach = this.reachOf(user);
    if (incidentId !== undefined) {
      if (!reach(incidentId)) return [];
      query.incidentId = incidentId;
    }
    return (await this.orders.list(actorOf(user), query)).map((o) => present(o, reach));
  }

  @Get("summary")
  @ApiReturns("OrderSummary")
  @RequirePermission("workorders:view")
  @ApiOperation({ summary: "Indicateurs des bons que ce compte suit (ouverts, en cours, en retard)" })
  summary(@CurrentUser() user: AuthUser) {
    return this.orders.summary(actorOf(user));
  }

  @Get(":id")
  @ApiReturns("OrderView")
  @RequirePermission("workorders:view")
  @ApiOperation({ summary: "Détail d'un bon de travail" })
  getOne(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.answer(user, (actor) => this.orders.getById(id, actor));
  }

  @Post()
  @ApiReturns("OrderView", { status: 201 })
  @RequirePermission("workorders:create")
  @ApiOperation({ summary: "Ouvrir un bon de travail", description: "Donné par la logistique, il est approuvé d'office ; ouvert par une unité pour elle-même, il attend la logistique." })
  @ApiResponse(FORBIDDEN)
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    this.assertIncident(user, dto.incidentId);
    return this.answer(user, (actor) => this.orders.create(dto, actor));
  }

  @Patch(":id")
  @ApiReturns("OrderView")
  @RequirePermission("workorders:update")
  @ApiOperation({ summary: "Corriger un bon", description: "L'unité ne corrige que ce qu'elle demande encore ; un bon approuvé est à la logistique. `incidentId` vide le détache." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  amend(@Param("id") id: string, @Body() dto: AmendOrderDto, @CurrentUser() user: AuthUser) {
    this.assertIncident(user, dto.incidentId);
    return this.answer(user, (actor) => this.orders.amend(id, dto, actor));
  }

  @Patch(":id/assignee")
  @ApiReturns("OrderView")
  @RequirePermission("workorders:update")
  @ApiOperation({ summary: "Désigner l'exécutant d'un bon", description: "Un bon approuvé devient assigné." })
  @ApiResponse(CONFLICT)
  assign(@Param("id") id: string, @Body() dto: AssignOrderDto, @CurrentUser() user: AuthUser) {
    return this.answer(user, (actor) => this.orders.assign(id, dto.assignee, actor));
  }

  @Patch(":id/status")
  @ApiReturns("OrderView")
  @RequirePermission("workorders:update")
  @ApiOperation({ summary: "Faire avancer un bon", description: "L'unité commence et rend le travail ; la logistique approuve, vérifie, ou renvoie avec ce qui est à reprendre (`note`)." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  changeStatus(@Param("id") id: string, @Body() dto: ChangeOrderStatusDto, @CurrentUser() user: AuthUser) {
    return this.answer(user, (actor) => this.orders.changeStatus(id, dto.status, actor, dto.note));
  }

  @Patch(":id/cancel")
  @ApiReturns("OrderView")
  @RequirePermission("workorders:update")
  @ApiOperation({ summary: "Annuler un bon de travail (motif obligatoire)", description: "Une unité retire sa demande tant qu'elle n'est pas approuvée." })
  @ApiResponse(FORBIDDEN)
  @ApiResponse(CONFLICT)
  cancel(@Param("id") id: string, @Body() dto: CancelOrderDto, @CurrentUser() user: AuthUser) {
    return this.answer(user, (actor) => this.orders.cancel(id, dto.reason, actor));
  }

  private reachOf(user: AuthUser) {
    return incidentReach(user, this.domain, this.visibility);
  }

  /** On n'ouvre un bon que pour une opération qu'on voit, et qui n'est pas close. */
  private assertIncident(user: AuthUser, incidentId: string | undefined): void {
    if (!incidentId) return;
    const inc = this.domain.findIncident(incidentId);
    if (!inc || !this.reachOf(user)(incidentId)) throw new NotFoundException(`Incident introuvable : ${incidentId}`);
    if (inc.st === "closed" || inc.archived) throw new ConflictException("Cette opération est close : elle n'a plus de travail à commander.");
  }

  private async answer(user: AuthUser, act: (actor: OrderActor) => Promise<OrderSnapshot>): Promise<OrderView> {
    try {
      return present(await act(actorOf(user)), this.reachOf(user));
    } catch (err) {
      return toHttp(err);
    }
  }
}

function present({ lateAlertedAt: _noted, incidentId, ...order }: OrderSnapshot, reach: (incidentId: string) => boolean): OrderView {
  if (!incidentId) return order;
  return reach(incidentId) ? { ...order, incidentId } : { ...order, incidentElsewhere: true };
}
