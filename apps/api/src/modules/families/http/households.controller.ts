// ============================================================================
// IRIS — adaptateur HTTP des familles d'un abri
//
// Lire : `shelters:view`, pour un abri que le compte voit. Les noms sont à ceux
// qui lisent les noms (`identities:view`) et à ceux qui tiennent l'abri ; les
// autres lisent le nombre de personnes et les besoins. Écrire : ceux qui
// tiennent la fiche de l'abri, son responsable d'abord.
// ============================================================================

import { Body, Controller, Get, HttpCode, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { readsNames } from "@/modules/domain/names";
import { HouseholdsService, type HouseholdsReader, type HouseholdsView } from "@/modules/families/application/households.service";
import { ChangeHouseholdDto, DepartureDto, NewHouseholdDto } from "@/modules/families/http/dto";
import { run } from "@/modules/families/http/errors";
import { responsibilityOfRole } from "@/shared/responsibilities";

@ApiTags("shelters")
@ApiBearerAuth()
@Controller("shelters/:id/families")
export class HouseholdsController {
  constructor(
    private readonly households: HouseholdsService,
    private readonly means: MeansViewService,
  ) {}

  private readerOf(user: AuthUser, shelterId: string): HouseholdsReader {
    if (!this.means.readerOf(user).sees("shelter", shelterId)) throw new NotFoundException(`Abri introuvable : ${shelterId}`);
    const mayWrite = user.permissions === "*" || user.permissions.includes("shelters:update");
    const own = responsibilityOfRole(user.role) ? user.scope?.shelter === shelterId : this.means.maintains(user, this.means.sideOf("shelter", shelterId));
    return { username: user.username, readsNames: readsNames(user), canKeep: mayWrite && own };
  }

  /** Écrire : l'abri du compte, ou un abri de son côté. */
  private keeperOf(user: AuthUser, shelterId: string): HouseholdsReader {
    this.means.assertMaintains(user, "shelter", shelterId);
    return this.readerOf(user, shelterId);
  }

  @Get()
  @ApiReturns("HouseholdsView")
  @RequirePermission("shelters:view")
  @ApiOperation({
    summary: "Le registre des familles d'un abri : présentes, parties, annoncées par un autre abri",
    description: "Sans `identities:view`, et hors de ceux qui tiennent l'abri, les noms ne sont pas servis (`namesHidden`).",
  })
  list(@Param("id") id: string, @CurrentUser() user: AuthUser): HouseholdsView {
    return run(() => this.households.view(id, this.readerOf(user, id)));
  }

  @Post()
  @HttpCode(201)
  @ApiReturns("HouseholdsView", { status: 201 })
  @RequirePermission("shelters:update")
  @RequireScope("shelter")
  @ApiOperation({
    summary: "Inscrire une famille qui arrive, déjà hébergée, ou annoncée par un autre abri",
    description: "Le nombre d'hébergés de l'abri suit, sauf pour une famille déjà comptée. 409 s'il ne reste pas assez de places.",
  })
  arrive(@Param("id") id: string, @Body() dto: NewHouseholdDto, @CurrentUser() user: AuthUser): HouseholdsView {
    return run(() => this.households.arrive(id, dto, this.keeperOf(user, id)));
  }

  @Patch(":fid")
  @ApiReturns("HouseholdsView")
  @RequirePermission("shelters:update")
  @RequireScope("shelter")
  @ApiOperation({ summary: "Corriger la fiche d'une famille présente ; le nombre d'hébergés suit" })
  change(@Param("id") id: string, @Param("fid") fid: string, @Body() dto: ChangeHouseholdDto, @CurrentUser() user: AuthUser): HouseholdsView {
    return run(() => this.households.change(id, fid, dto, this.keeperOf(user, id)));
  }

  @Post(":fid/departure")
  @HttpCode(200)
  @ApiReturns("HouseholdsView")
  @RequirePermission("shelters:update")
  @RequireScope("shelter")
  @ApiOperation({
    summary: "Enregistrer le départ d'une famille, et où elle va",
    description: "Vers un autre abri, elle y est annoncée et n'y compte qu'une fois reçue.",
  })
  depart(@Param("id") id: string, @Param("fid") fid: string, @Body() dto: DepartureDto, @CurrentUser() user: AuthUser): HouseholdsView {
    return run(() => {
      const reader = this.keeperOf(user, id);
      // Un abri que ce compte ne voit pas ne se devine pas par ce biais.
      if (dto.shelterId && !this.means.readerOf(user).sees("shelter", dto.shelterId)) throw new NotFoundException(`Abri introuvable : ${dto.shelterId}`);
      return this.households.depart(id, fid, dto, reader);
    });
  }
}
