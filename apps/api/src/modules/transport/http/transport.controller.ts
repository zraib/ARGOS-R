// ============================================================================
// IRIS — adaptateur HTTP des mouvements de transport
//
// Lire les mouvements : `dispatch:view`. Inscrire un mouvement :
// `dispatch:create`. Le modifier, le faire partir, déclarer un point de
// situation ou l'arrivée, l'annuler : `dispatch:update`. Les véhicules nommés
// proposés pour composer un mouvement ne sont servis qu'à un compte qui lit
// aussi l'équipement (`equipment:view`).
//
// Double garde, comme la file du répartiteur : la permission dit si le rôle
// lit les mouvements, la doctrine de visibilité dit LESQUELS — ceux des
// incidents que le compte voit. Hors de sa portée, un mouvement ou un incident
// est « introuvable » (404), jamais « interdit ». Chaque côté conduit ses
// convois (403 sinon) ; les civils déclarent l'arrivée de ceux qui viennent
// pour eux (ADR 0094).
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { TransportService, type TransportBoardView } from "@/modules/transport/application/transport.service";
import { CancelTransportDto, TransportChangeDto, NewTransportDto, TransportReportDto } from "@/modules/transport/http/dto";
import { TransportReaders, run } from "@/modules/transport/http/readers";

@ApiTags("transport")
@ApiBearerAuth()
@Controller("transport/movements")
export class TransportController {
  constructor(
    private readonly transport: TransportService,
    private readonly readers: TransportReaders,
  ) {}

  @Get()
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:view")
  @ApiOperation({ summary: "Mouvements de transport des incidents que le compte voit : en route d'abord, puis prévus, puis arrivés et annulés, avec leur avancement et leur position du moment" })
  board(@CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return this.transport.view(this.readers.of(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("TransportBoardView", { status: 201 })
  @RequirePermission("dispatch:create")
  @ApiOperation({
    summary: "Inscrire un mouvement pour un incident visible, prévu ou parti à l'instant — 404 si l'incident ou un véhicule est inconnu",
    description: "`stock` prend du matériel dans les parcs des unités, avec le droit d'affecter (`assignments:create`) : il est engagé sur l'opération, et rentre au parc si le mouvement est annulé.",
  })
  create(@Body() dto: NewTransportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.create(dto, this.readers.of(user)));
  }

  @Patch(":id")
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Modifier un mouvement prévu ou en route — 409 s'il est arrivé ou annulé, ou pour la durée d'un mouvement déjà parti" })
  update(@Param("id") id: string, @Body() dto: TransportChangeDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    if (Object.values(dto).every((v) => v === undefined)) throw new BadRequestException("Rien à modifier.");
    return run(() => this.transport.update(id, dto, this.readers.of(user)));
  }

  @Post(":id/depart")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Départ d'un mouvement prévu : le serveur fixe l'heure de départ et l'arrivée prévue — 409 s'il n'est pas prévu" })
  depart(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.depart(id, this.readers.of(user)));
  }

  @Post(":id/report")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Point de situation d'un mouvement en route : position, temps restant, observation — 409 s'il n'est pas en route" })
  report(@Param("id") id: string, @Body() dto: TransportReportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.report(id, dto, this.readers.of(user)));
  }

  @Post(":id/arrive")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Arrivée d'un mouvement en route — 409 s'il n'est pas en route" })
  arrive(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.arrive(id, this.readers.of(user)));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @ApiReturns("TransportBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Annuler un mouvement prévu ou en route, motif à l'appui — 409 s'il est arrivé ou déjà annulé" })
  cancel(@Param("id") id: string, @Body() dto: CancelTransportDto, @CurrentUser() user: AuthUser): Promise<TransportBoardView> {
    return run(() => this.transport.cancel(id, dto.reason, this.readers.of(user)));
  }
}
