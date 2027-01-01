// ============================================================================
// IRIS — adaptateur HTTP de la file du répartiteur
//
// Lire la file : `dispatch:view`. Inscrire un besoin : `dispatch:create`.
// Annuler un besoin : `dispatch:update`. Servir un besoin émet un ordre vers
// l'unité : il faut `dispatch:update` ET `missions:create`, comme pour engager
// une unité depuis l'écran.
//
// Double garde, comme les formulaires ICS : la permission dit si le rôle lit
// la file, la doctrine de visibilité dit QUELS besoins — ceux des incidents
// que le compte voit. Hors de sa portée, un besoin ou un incident est
// « introuvable » (404), jamais « interdit » : la réponse ne lui apprend pas
// qu'il existe.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DispatchService, type DispatchBoardView } from "@/modules/dispatch/application/dispatch.service";
import { DispatchReaders, run } from "@/modules/dispatch/http/readers";
import { CancelNeedDto, ConvoyForNeedDto, ForwardNeedDto, NewNeedDto, ServeNeedDto, SettleNeedDto } from "@/modules/dispatch/http/dto";

@ApiTags("dispatch")
@ApiBearerAuth()
@Controller("dispatch/needs")
export class DispatchController {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly readers: DispatchReaders,
  ) {}

  @Get()
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:view")
  @ApiOperation({ summary: "Besoins de la file des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui en sont sortis" })
  board(@CurrentUser() user: AuthUser): DispatchBoardView {
    return this.dispatch.view(this.readers.of(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("DispatchBoardView", { status: 201 })
  @RequirePermission("dispatch:create")
  @ApiOperation({
    summary: "Inscrire un besoin dans la file, pour un incident visible — 404 si l'incident est inconnu ou hors de portée",
    description: "`to` dit à qui l'on demande. La demande arrive au PC qui affecte (PC FAR, ou COIA tant qu'aucun n'est activé ; PC opérationnel) et prévient son chef et la cellule que sa nature désigne. Sans réponse après 15 minutes (urgent) ou 60, IRIS alerte le niveau au-dessus.",
  })
  create(@Body() dto: NewNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.create(dto, this.readers.of(user)));
  }

  @Post(":id/serve")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("unit_assignments:create")
  @ApiOperation({
    summary: "Servir un besoin : affecter une unité libre à l'incident, et sortir le besoin de la file",
    description: "Le COIA et le PC FAR engagent les unités militaires, le PC opérationnel les unités civiles (403 sinon). Une unité militaire qui sert une demande civile est partagée avec les civils de l'incident. Il revient dans la file si l'unité refuse l'ordre ou si son émetteur la relève. 409 si le besoin n'attend plus ou si l'unité est déjà engagée.",
  })
  serve(@Param("id") id: string, @Body() dto: ServeNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.serve(id, dto, this.readers.of(user)));
  }

  @Post(":id/convoy")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({
    summary: "Répondre à un besoin par un convoi : vivres, matériel, évacuation",
    description:
      "Le convoi est inscrit sur l'opération du besoin, prévu ou parti à l'instant. `stock` le charge dans les parcs des unités, avec le droit d'affecter (`assignments:create`). " +
      "Le besoin est servi ; l'arrivée du convoi le satisfait, son annulation le remet dans la file et rend le matériel au parc (ADR 0094).",
  })
  @ApiResponse({ status: 403, description: "Le besoin attend à un autre niveau, ou le compte n'affecte pas ce matériel." })
  @ApiResponse({ status: 409, description: "Le besoin n'attend plus, ou le stock ne suffit pas." })
  convoy(@Param("id") id: string, @Body() dto: ConvoyForNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.sendConvoy(id, { ...dto }, this.readers.of(user)));
  }

  @Post(":id/forward")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({
    summary: "Transmettre un besoin au niveau au-dessus : PC tactique, PC FAR, COIA ; le PC opérationnel en fait une demande de concours",
  })
  @ApiResponse({ status: 403, description: "Le besoin attend à un autre niveau." })
  @ApiResponse({ status: 409, description: "Le besoin n'attend plus, ou personne n'est au-dessus." })
  forward(@Param("id") id: string, @Body() dto: ForwardNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.forward(id, dto.note, this.readers.of(user)));
  }

  @Post(":id/settle")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:update")
  @ApiOperation({ summary: "Régler un besoin sans engager d'unité, et dire ce qui a été fait — réservé au niveau où il attend, ou à un niveau au-dessus" })
  @ApiResponse({ status: 403, description: "Le besoin attend à un autre niveau." })
  settle(@Param("id") id: string, @Body() dto: SettleNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.settle(id, dto.note, this.readers.of(user)));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @ApiReturns("DispatchBoardView")
  @RequirePermission("dispatch:create")
  @ApiOperation({
    summary: "Annuler un besoin qui attend, motif à l'appui — 409 s'il est servi (relever l'unité d'abord) ou déjà annulé",
    description: "Celui qui l'a inscrit, ou son PC, retire le sien ; le niveau où il attend le refuse : l'auteur est prévenu du motif.",
  })
  @ApiResponse({ status: 403, description: "Le besoin d'un autre, qui attend à un autre niveau." })
  cancel(@Param("id") id: string, @Body() dto: CancelNeedDto, @CurrentUser() user: AuthUser): Promise<DispatchBoardView> {
    return run(() => this.dispatch.cancel(id, dto.reason, this.readers.of(user)));
  }
}
