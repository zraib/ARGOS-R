// ============================================================================
// IRIS — adaptateur HTTP du stock d'un hôpital de campagne (réponse 67, ADR 0056)
//
// Module `hospinet` de la matrice, comme la fiche elle-même. Lire :
// `hospinet:view`, pour qui voit cet hôpital de campagne (un compte civil ne
// voit pas les militaires). Écrire : `hospinet:update`, et seulement qui tient
// la fiche : son responsable dès qu'il est nommé, sinon les cellules qui
// tiennent le réseau, et l'Administration.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { FieldStockService, type FieldStockView, type StockReader } from "@/modules/field-stock/application/field-stock.service";
import { StockConflictError, StockNotFoundError, StockValidationError } from "@/modules/field-stock/domain/field-stock";
import { NewStockItemDto, NewStockSlipDto, StockItemChangeDto } from "@/modules/field-stock/http/dto";
import { responsibilityOfRole } from "@/shared/responsibilities";

const NOT_HIS = "Ce stock est tenu par le responsable de l'hôpital de campagne.";

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof StockValidationError) throw new BadRequestException(e.message);
    if (e instanceof StockNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof StockConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("field-hospitals")
@ApiBearerAuth()
@Controller("field-hospitals/:fid/stock")
export class FieldStockController {
  constructor(
    private readonly stock: FieldStockService,
    private readonly means: MeansViewService,
  ) {}

  /** Tient-il ce stock ? Les mêmes règles que la fiche : droit de la matrice, côté, responsable nommé. */
  private readerOf(user: AuthUser, fid: string): StockReader {
    const kind = responsibilityOfRole(user.role);
    const mine = kind ? kind === "field_hospital" && user.scope?.field_hospital === fid : this.means.maintains(user, this.means.sideOf("field_hospital", fid));
    const may = user.permissions === "*" || user.permissions.includes("hospinet:update");
    return { username: user.username, canKeep: mine && may && this.means.keepsField(user, fid) };
  }

  private write(user: AuthUser, fid: string, act: (reader: StockReader) => FieldStockView): FieldStockView {
    this.means.assertMaintains(user, "field_hospital", fid);
    this.means.assertKeepsField(user, fid);
    return run(() => act(this.readerOf(user, fid)));
  }

  @Get()
  @ApiReturns("FieldStockView")
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Stock d'un hôpital de campagne : ses articles, ce qui manque d'abord, et ses derniers bons" })
  view(@Param("fid") fid: string, @CurrentUser() user: AuthUser): FieldStockView {
    if (!this.means.readerOf(user).sees("field_hospital", fid)) throw new NotFoundException(`Hôpital de campagne introuvable : ${fid}`);
    return run(() => this.stock.view(fid, this.readerOf(user, fid)));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("FieldStockView", { status: 201 })
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({ summary: "Ajouter un article, son seuil et ce qu'il y en a déjà", description: "409 si un article porte déjà ce nom, ou si l'hôpital est replié." })
  @ApiResponse({ status: 403, description: NOT_HIS })
  add(@Param("fid") fid: string, @Body() dto: NewStockItemDto, @CurrentUser() user: AuthUser): FieldStockView {
    return this.write(user, fid, (reader) => this.stock.add(fid, dto, reader));
  }

  @Post("slips")
  @HttpCode(201)
  @ApiReturns("FieldStockView", { status: 201 })
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({
    summary: "Établir un bon : reçu, utilisé, cédé ou compté, sur un ou plusieurs articles",
    description: "Tout passe, ou rien. 409 s'il sort plus que le stock, si l'arrivée de la demande est déjà notée, ou si l'hôpital replié reçoit ou consomme.",
  })
  @ApiResponse({ status: 403, description: NOT_HIS })
  record(@Param("fid") fid: string, @Body() dto: NewStockSlipDto, @CurrentUser() user: AuthUser): FieldStockView {
    return this.write(user, fid, (reader) => this.stock.record(fid, dto, reader));
  }

  @Patch(":itemId")
  @ApiReturns("FieldStockView")
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({ summary: "Changer le nom, la famille, l'unité ou le seuil d'un article ; sa quantité bouge par un bon" })
  @ApiResponse({ status: 403, description: NOT_HIS })
  edit(@Param("fid") fid: string, @Param("itemId") itemId: string, @Body() dto: StockItemChangeDto, @CurrentUser() user: AuthUser): FieldStockView {
    return this.write(user, fid, (reader) => this.stock.edit(fid, itemId, dto, reader));
  }

  @Delete(":itemId")
  @ApiReturns("FieldStockView")
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({ summary: "Retirer un article épuisé ; ses bons restent au journal", description: "409 s'il en reste." })
  @ApiResponse({ status: 403, description: NOT_HIS })
  remove(@Param("fid") fid: string, @Param("itemId") itemId: string, @CurrentUser() user: AuthUser): FieldStockView {
    return this.write(user, fid, (reader) => this.stock.remove(fid, itemId, reader));
  }
}
