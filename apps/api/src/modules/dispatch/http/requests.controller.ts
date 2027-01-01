// ============================================================================
// IRIS — adaptateur HTTP des demandes d'une entité
//
// Un responsable (hôpital, hôpital de campagne, abri, morgue, unité, parc)
// demande un moyen AU NOM DE SON ENTITÉ. Sa demande entre dans la même file que
// les besoins de la conduite : c'est là qu'on la sert ou qu'on la refuse. Lui
// ne lit pas la file, il lit ses demandes et la réponse qu'elles reçoivent. Le
// directeur d'un hôpital répond, ici aussi, à celles de ses hôpitaux de campagne.
//
// Droits : la ligne `missions` de la matrice, celle où les responsables
// « demandent, acceptent et jalonnent ». L'entité vient de la portée du compte,
// jamais de la requête.
// ============================================================================

import { Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { DomainService } from "@/modules/domain/domain.service";
import { DispatchService, type EntityReader, type EntityRequestsView } from "@/modules/dispatch/application/dispatch.service";
import { FieldStockService } from "@/modules/field-stock/application/field-stock.service";
import { DispatchReaders, run } from "@/modules/dispatch/http/readers";
import { CancelNeedDto, EntityRequestDto, ForwardNeedDto, SettleNeedDto } from "@/modules/dispatch/http/dto";

@ApiTags("dispatch")
@ApiBearerAuth()
@Controller("dispatch/requests")
export class RequestsController {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly domain: DomainService,
    private readonly readers: DispatchReaders,
    private readonly stock: FieldStockService,
  ) {}

  /** Le responsable et son entité. Un compte qui ne tient rien n'a personne au nom de qui demander. */
  private readerOf(user: AuthUser): EntityReader {
    const kind = responsibilityOfRole(user.role);
    const id = kind ? user.scope?.[kind] : undefined;
    const entity = kind && id ? this.domain.entityOf(kind, id) : undefined;
    if (!kind || !id || !entity) throw new ForbiddenException("Réservé au responsable d'une entité ; la conduite inscrit ses besoins dans la file.");
    const reader = this.readers.of(user);
    const parent = kind === "field_hospital" ? this.domain.findField(id)?.hid : undefined;
    const hospital = parent ? this.domain.findHospital(parent) : undefined;
    return {
      ...reader,
      // La matrice dit déjà qu'il répond ici (`missions`) ; ce qu'il reçoit dit à quoi.
      rights: { ...reader.rights, canEdit: true },
      entity: { kind, id, name: entity.nom },
      ...(entity.ll ? { point: entity.ll } : {}),
      ...(parent && hospital ? { attached: { id: parent, name: hospital.nom, side: this.domain.sideOf("hospital", parent) ?? "military" } } : {}),
    };
  }

  @Get()
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:view")
  @ApiOperation({ summary: "Demandes de moyens de l'entité du compte, avec la réponse reçue" })
  @ApiResponse({ status: 403, description: "Ce compte ne tient aucune entité." })
  mine(@CurrentUser() user: AuthUser): EntityRequestsView {
    return this.dispatch.requests(this.readerOf(user));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("EntityRequestsView", { status: 201 })
  @RequirePermission("missions:create")
  @ApiOperation({
    summary: "Demander un moyen au nom de son entité, pour un incident visible",
    description:
      "Un hôpital de campagne s'adresse à son hôpital de rattachement, une entité militaire au PC tactique (au PC FAR, puis au COIA, s'il n'y en a pas), une entité civile au PC opérationnel : le serveur le sait, l'écran ne le demande pas. " +
      "La demande entre dans la file, au point où se trouve l'entité. 404 si l'incident est inconnu ou hors de portée.",
  })
  @ApiResponse({ status: 403, description: "Ce compte ne tient aucune entité." })
  ask(@Body() dto: EntityRequestDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    const reader = this.readerOf(user);
    const { supply } = dto;
    if (supply && !(reader.entity.kind === "field_hospital" && this.stock.item(reader.entity.id, supply.itemId))) {
      throw new NotFoundException(`Article ${supply.itemId} introuvable dans votre stock.`);
    }
    return run(() => this.dispatch.ask(dto, reader));
  }

  @Post(":id/withdraw")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Retirer une demande de son entité qui attend encore, motif à l'appui — 409 si elle a déjà reçu une réponse" })
  withdraw(@Param("id") id: string, @Body() dto: CancelNeedDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.withdraw(id, dto.reason, this.readerOf(user)));
  }

  @Post(":id/received")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Le convoi qui répondait à une demande de son entité est arrivé — 409 si aucun convoi n'est en route, ou s'il est déjà arrivé" })
  received(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.received(id, this.readerOf(user)));
  }

  @Post(":id/settle")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Hôpital de rattachement : régler la demande d'un de ses hôpitaux de campagne, et dire comment" })
  @ApiResponse({ status: 404, description: "Cette demande n'est pas adressée à l'hôpital du compte." })
  settle(@Param("id") id: string, @Body() dto: SettleNeedDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.answerReceived(id, "settle", dto.note, this.readerOf(user)));
  }

  @Post(":id/forward")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Hôpital de rattachement : transmettre la demande au PC qui conduit l'incident" })
  forward(@Param("id") id: string, @Body() dto: ForwardNeedDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.answerReceived(id, "forward", dto.note, this.readerOf(user)));
  }

  @Post(":id/refuse")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Hôpital de rattachement : refuser la demande d'un de ses hôpitaux de campagne, motif à l'appui" })
  refuse(@Param("id") id: string, @Body() dto: CancelNeedDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.answerReceived(id, "refuse", dto.reason, this.readerOf(user)));
  }
}
