// ============================================================================
// IRIS — adaptateur HTTP des demandes d'une entité
//
// Un responsable (hôpital, hôpital de campagne, abri, morgue, unité, parc)
// demande un moyen AU NOM DE SON ENTITÉ. Sa demande entre dans la même file que
// les besoins de la conduite : c'est là qu'on la sert ou qu'on la refuse. Lui
// ne lit pas la file, il lit ses demandes et la réponse qu'elles reçoivent.
//
// Droits : la ligne `missions` de la matrice, celle où les responsables
// « demandent, acceptent et jalonnent ». L'entité vient de la portée du compte,
// jamais de la requête.
// ============================================================================

import { Body, Controller, ForbiddenException, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { DomainService } from "@/modules/domain/domain.service";
import { DispatchService, type EntityReader, type EntityRequestsView } from "@/modules/dispatch/application/dispatch.service";
import { DispatchReaders, run } from "@/modules/dispatch/http/readers";
import { CancelNeedDto, EntityRequestDto } from "@/modules/dispatch/http/dto";

@ApiTags("dispatch")
@ApiBearerAuth()
@Controller("dispatch/requests")
export class RequestsController {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly domain: DomainService,
    private readonly readers: DispatchReaders,
  ) {}

  /** Le responsable et son entité. Un compte qui ne tient rien n'a personne au nom de qui demander. */
  private readerOf(user: AuthUser): EntityReader {
    const kind = responsibilityOfRole(user.role);
    const id = kind ? user.scope?.[kind] : undefined;
    const entity = kind && id ? this.domain.entityOf(kind, id) : undefined;
    if (!kind || !id || !entity) throw new ForbiddenException("Réservé au responsable d'une entité ; la conduite inscrit ses besoins dans la file.");
    return { ...this.readers.of(user), entity: { kind, id, name: entity.nom }, ...(entity.ll ? { point: entity.ll } : {}) };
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
      "Une entité militaire s'adresse au PC FAR (le COIA est prévenu), une entité civile au PC opérationnel : le serveur le sait, l'écran ne le demande pas. " +
      "La demande entre dans la file, au point où se trouve l'entité. 404 si l'incident est inconnu ou hors de portée.",
  })
  @ApiResponse({ status: 403, description: "Ce compte ne tient aucune entité." })
  ask(@Body() dto: EntityRequestDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.ask(dto, this.readerOf(user)));
  }

  @Post(":id/withdraw")
  @HttpCode(200)
  @ApiReturns("EntityRequestsView")
  @RequirePermission("missions:create")
  @ApiOperation({ summary: "Retirer une demande de son entité qui attend encore, motif à l'appui — 409 si elle a déjà reçu une réponse" })
  withdraw(@Param("id") id: string, @Body() dto: CancelNeedDto, @CurrentUser() user: AuthUser): Promise<EntityRequestsView> {
    return run(() => this.dispatch.withdraw(id, dto.reason, this.readerOf(user)));
  }
}
