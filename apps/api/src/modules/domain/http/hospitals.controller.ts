// ============================================================================
// ARGOS — adaptateur HTTP du domaine · réseau hospitalier Hospinet — établissements et services (hôpitaux de campagne : module `field-hospitals`)
//
// Issu de la découpe de l'ancien `domain.controller.ts` (60 routes, 12 services
// injectés, un seul fichier). Chaque contrôleur n'injecte que ce qu'il emploie ;
// les permissions et portées de chaque route sont INCHANGÉES — la suite de tests
// et `authz-coverage.spec.ts` en font foi.
// ============================================================================

import { Body, Delete, Get, NotFoundException, Param, Patch, Post, Controller } from "@nestjs/common";
import { ApiOperation, ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { CreateHospitalDto, CreateWardDto, HospitalDeathDto, UpdateHospitalDto, UpdateWardDto } from "@/modules/domain/dto";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DeathsService } from "@/modules/domain/deaths.service";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { assertRemover, removalOutcome } from "@/modules/domain/http/removal";
import { LeadsService } from "@/modules/domain/leads.service";
import type { Hospital } from "@/modules/domain/domain.types";
import { sideOfHospitalKind } from "@/shared/sides";

@ApiTags("domain")
@ApiBearerAuth()
@Controller()
export class HospitalsController {
  constructor(
    private readonly domain: DomainService,
    private readonly leads: LeadsService,
    private readonly means: MeansViewService,
    private readonly deaths: DeathsService,
  ) {}

  @Get("hospitals")
  @ApiReturns("Hospital", { array: true })
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Liste des hôpitaux", description: "Un compte civil n'y lit que le réseau public, et les hôpitaux militaires que le PC FAR lui partage." })
  hospitals(@CurrentUser() user: AuthUser) {
    const reader = this.means.readerOf(user);
    return this.domain.listHospitals().filter((h) => reader.sees("hospital", h.id));
  }

  @Post("hospitals")
  @ApiReturns("Hospital", { status: 201 })
  @RequirePermission("hospinet:create")
  @ApiOperation({ summary: "Créer un hôpital (audité)" })
  createHospital(@Body() dto: CreateHospitalDto, @CurrentUser() user: AuthUser) {
    this.means.assertOpensSites(user);
    this.means.sideToCreate(user, sideOfHospitalKind(dto.kind ?? "mil"), "military");
    return this.domain.createHospital({ ...dto, lead: this.leads.read(dto.lead) ?? undefined });
  }

  @Patch("hospitals/:id")
  @ApiReturns("Hospital")
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Mettre à jour un établissement — un responsable ne peut agir que sur le sien" })
  updateHospital(@Param("id") id: string, @Body() dto: UpdateHospitalDto, @CurrentUser() user: AuthUser) {
    this.means.assertMaintains(user, "hospital", id);
    const { lead, ...patch } = dto;
    // Lu AVANT d'écrire : un matricule inconnu refuse tout le geste.
    const designe = this.leads.read(lead);
    const h = this.domain.updateHospital(id, patch);
    if (!h) throw new NotFoundException(`Établissement introuvable : ${id}`);
    return designe === undefined ? h : (this.domain.setLead("hospital", id, designe) as Hospital);
  }

  // --- services de soins d'un établissement --------------------------------
  // Lecture ouverte à qui peut lire le réseau ; toute ÉCRITURE est cantonnée
  // à l'établissement dont le compte a la responsabilité (@RequireScope).

  @Delete("hospitals/:id")
  @ApiReturns("Ok")
  @RequirePermission("hospinet:archive")
  @ApiOperation({
    summary: "Retirer un établissement du réseau (audité) — seulement vide et libre",
    description: "409 tant qu'il a des lits occupés ou réservés, un hôpital de campagne ouvert, un site mortuaire rattaché, des personnes ou des véhicules inscrits, un engagement sur un incident ouvert, ou un compte responsable. Ses services partent avec lui.",
  })
  async removeHospital(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return removalOutcome(await this.domain.removeEntity("hospital", id, user.username), "Établissement", id);
  }

  @Get("hospitals/:id/wards")
  @ApiReturns("HospitalWard", { array: true })
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Services de soins d'un établissement" })
  listWards(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    if (!this.domain.findHospital(id) || !this.means.readerOf(user).sees("hospital", id)) throw new NotFoundException(`Établissement introuvable : ${id}`);
    return this.domain.listWards(id);
  }

  @Post("hospitals/:id/deceased")
  @ApiReturns("MortuaryRecord", { status: 201 })
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({
    summary: "Décès en établissement : annoncer le transfert du corps vers un site mortuaire — depuis SON établissement uniquement",
    description: "Avec `incidentId`, la personne compte dans le bilan de l'opération. Le responsable de la morgue est prévenu ; il confirme la réception. Un blessé suivi au tri se confie par `/triage/victims/:id/morgue`.",
  })
  declareDeath(@Param("id") id: string, @Body() dto: HospitalDeathDto, @CurrentUser() user: AuthUser) {
    this.means.assertMaintains(user, "hospital", id);
    const hospital = this.domain.findHospital(id);
    if (!hospital) throw new NotFoundException(`Établissement introuvable : ${id}`);
    const record = this.deaths.declare({ kind: "hospital", id, label: hospital.nom }, dto, user);
    // Le patient ne tient plus de lit ; la prochaine déclaration de l'établissement fait foi.
    this.domain.shiftOccupancy(id, -1);
    return record;
  }

  @Post("hospitals/:id/wards")
  @ApiReturns("HospitalWard", { status: 201 })
  @RequirePermission("hospinet:create")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Ouvrir un service de soins — dans SON établissement uniquement" })
  createWard(@Param("id") id: string, @Body() dto: CreateWardDto, @CurrentUser() user: AuthUser) {
    this.means.assertMaintains(user, "hospital", id);
    if (!this.domain.findHospital(id)) throw new NotFoundException(`Établissement introuvable : ${id}`);
    return this.domain.createWard(id, dto);
  }

  @Patch("hospitals/:id/wards/:wid")
  @ApiReturns("HospitalWard")
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Modifier un service de soins — dans SON établissement uniquement" })
  updateWard(@Param("id") id: string, @Param("wid") wid: string, @Body() dto: UpdateWardDto, @CurrentUser() user: AuthUser) {
    this.means.assertMaintains(user, "hospital", id);
    const w = this.domain.updateWard(id, wid, dto);
    if (!w) throw new NotFoundException(`Service introuvable dans ${id} : ${wid}`);
    return w;
  }

  @Delete("hospitals/:id/wards/:wid")
  @ApiReturns("Ok")
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Fermer un service de soins", description: "Réservé au responsable de l'établissement, dans le sien, et à l'Administration (403 sinon)." })
  deleteWard(@Param("id") id: string, @Param("wid") wid: string, @CurrentUser() user: AuthUser) {
    assertRemover(user, "hospinet:archive");
    if (!this.domain.deleteWard(id, wid)) throw new NotFoundException(`Service introuvable dans ${id} : ${wid}`);
    return { ok: true as const };
  }
}
