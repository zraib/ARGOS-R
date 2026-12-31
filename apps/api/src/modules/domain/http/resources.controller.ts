// ============================================================================
// ARGOS — adaptateur HTTP du domaine · unités, abris, parcs d'équipement, morgues
//
// Issu de la découpe de l'ancien `domain.controller.ts` (60 routes, 12 services
// injectés, un seul fichier). Chaque contrôleur n'injecte que ce qu'il emploie ;
// les permissions et portées de chaque route sont INCHANGÉES — la suite de tests
// et `authz-coverage.spec.ts` en font foi.
// ============================================================================

import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";
import { assertRemover, removalOutcome } from "@/modules/domain/http/removal";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AdmitBodyDto, CreateEquipDto, CreateMorgueDto, CreateUnitDto, DeployMobileMorgueDto, TransferBodyDto, UpdateEquipDto, UpdateMorgueDto, UpdateMortuaryRecordDto, CreateShelterDto, UpdateShelterDto, UpdateUnitDto } from "@/modules/domain/dto";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { UsersService } from "@/modules/iam/users.service";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { LeadsService } from "@/modules/domain/leads.service";
import type { MorgueSite, Shelter, Unit } from "@/modules/domain/domain.types";
import { incidentReach, shelterForReader } from "@/modules/domain/incident-reach";
import { responsibilityOfRole } from "@/shared/responsibilities";

@ApiTags("domain")
@ApiBearerAuth()
@Controller()
export class ResourcesController {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly users: UsersService,
    private readonly leads: LeadsService,
    private readonly means: MeansViewService,
  ) {}

  /** Le responsable saisi, lu dans le registre des comptes (ADR 0035) ; `undefined` s'il n'est pas saisi. */
  private leadOf(matricule: string | undefined) {
    return this.leads.read(matricule) ?? undefined;
  }

  @Get("units")
  @ApiReturns("Unit", { array: true })
  @RequirePermission("teams:view")
  @ApiOperation({
    summary: "Liste des unités visibles.",
    description: "Tout le pays, pour demander des renforts extérieurs. Un compte civil n'y lit que les unités civiles, et les militaires que le PC FAR lui partage.",
  })
  units(@CurrentUser() user: AuthUser) {
    const reader = this.means.readerOf(user);
    return this.domain.listUnits().filter((u) => reader.sees("unit", u.id));
  }

  @Post("units")
  @ApiReturns("Unit", { status: 201 })
  @RequirePermission("teams:create")
  @ApiOperation({ summary: "Créer une unité (audité)" })
  createUnit(@Body() dto: CreateUnitDto) {
    return this.domain.createUnit({ ...dto, lead: this.leadOf(dto.lead) });
  }

  @Patch("units/:id")
  @ApiReturns("Unit")
  @RequirePermission("units:update")
  @RequireScope("unit")
  @ApiOperation({ summary: "Mettre à jour une unité — un responsable ne peut agir que sur la sienne" })
  updateUnit(@Param("id") id: string, @Body() dto: UpdateUnitDto) {
    const { lead, ...patch } = dto;
    // Lu AVANT d'écrire : un matricule inconnu refuse tout le geste.
    const designe = this.leads.read(lead);
    const u = this.domain.updateUnit(id, patch);
    if (!u) throw new NotFoundException(`Unité introuvable : ${id}`);
    return designe === undefined ? u : (this.domain.setLead("unit", id, designe) as Unit);
  }

  @Delete("units/:id")
  @ApiReturns("Ok")
  @RequirePermission("units:archive")
  @ApiOperation({
    summary: "Retirer une unité du réseau (audité) — seulement vide et libre",
    description: "409 tant qu'elle est déployée ou engagée sur un incident ouvert, qu'elle tient des personnes, des véhicules ou du matériel, ou qu'un compte en est responsable ; le message dit tout ce qui reste à faire.",
  })
  async removeUnit(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return removalOutcome(await this.domain.removeEntity("unit", id, user.username), "Unité", id);
  }

  // --- abris ----------------------------------------------------------------

  @Get("shelters")
  @ApiReturns("Shelter", { array: true })
  @RequirePermission("shelters:view")
  @ApiOperation({ summary: "Liste des abris d'hébergement — l'incident d'un abri rattaché hors de la portée du compte est tu (`incidentElsewhere`)" })
  shelters(@CurrentUser() user: AuthUser) {
    const reach = incidentReach(user, this.domain, this.visibility);
    const reader = this.means.readerOf(user);
    return this.domain.listShelters().filter((s) => reader.sees("shelter", s.id)).map((s) => shelterForReader(s, reach));
  }

  /**
   * Le rattachement d'un abri à un incident (ADR 0036) : l'incident doit être
   * dans la portée du compte. Hors portée ou inconnu, même 404 — l'existence
   * d'une opération qu'on ne voit pas ne se devine pas par ce biais.
   */
  private checkShelterIncident(incidentId: string | undefined, user: AuthUser): void {
    const id = incidentId?.trim();
    if (!id) return;
    if (!incidentReach(user, this.domain, this.visibility)(id)) throw new NotFoundException(`Incident inconnu : ${id}`);
  }

  @Post("shelters")
  @ApiReturns("Shelter", { status: 201 })
  @RequirePermission("shelters:create")
  @ApiOperation({
    summary: "Ouvrir un abri (audité).",
    description:
      "Comme pour les unités, la création d'une entité revient à son administrateur ou à son " +
      "responsable — pas à la conduite opérative, qui la CONSULTE et l'emploie. Les répartitions " +
      "par âge partent à zéro : un abri qu'on ouvre n'a pas encore de recensement.",
  })
  createShelter(@Body() dto: CreateShelterDto, @CurrentUser() user: AuthUser) {
    this.checkShelterIncident(dto.incidentId, user);
    return this.domain.createShelter({ ...dto, lead: this.leadOf(dto.lead) });
  }

  @Patch("shelters/:id")
  @ApiReturns("Shelter")
  @RequirePermission("shelters:update")
  @RequireScope("shelter")
  @ApiOperation({ summary: "Mettre à jour un abri — un responsable ne peut agir que sur le sien" })
  updateShelter(@Param("id") id: string, @Body() dto: UpdateShelterDto, @CurrentUser() user: AuthUser) {
    this.assertMayChangeSide(dto.side, user);
    const { lead, ...patch } = dto;
    const designe = this.leads.read(lead);
    // Détacher (chaîne vide) reste permis : c'est rendre l'abri à lui-même.
    if (patch.incidentId !== undefined && patch.incidentId.trim() !== this.domain.findShelter(id)?.incidentId) this.checkShelterIncident(patch.incidentId, user);
    const sh = this.domain.updateShelter(id, patch);
    if (!sh) throw new NotFoundException(`Abri introuvable : ${id}`);
    const out = designe === undefined ? sh : (this.domain.setLead("shelter", id, designe) as Shelter);
    return shelterForReader(out, incidentReach(user, this.domain, this.visibility));
  }

  @Delete("shelters/:id")
  @ApiReturns("Ok")
  @RequirePermission("shelters:archive")
  @ApiOperation({
    summary: "Fermer et retirer un abri (audité) — seulement vide",
    description: "409 tant qu'il héberge quelqu'un, qu'il tient des personnes ou des véhicules, ou qu'un compte en est responsable.",
  })
  async removeShelter(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return removalOutcome(await this.domain.removeEntity("shelter", id, user.username), "Abri", id);
  }

  // --- parc d'équipement -----------------------------------------------------
  // La route porte l'identifiant de l'UNITÉ détentrice (et non celui de
  // l'article) : le ScopeGuard peut ainsi cantonner sans connaître la ressource,
  // exactement comme pour les services de soins d'un hôpital.

  @Get("equipment-parks/:id/items")
  @ApiReturns("EquipItem", { array: true })
  @RequirePermission("equipment:view")
  @ApiOperation({ summary: "Parc d'équipement d'une unité" })
  parkItems(@Param("id") id: string) {
    if (!this.domain.findUnit(id)) throw new NotFoundException(`Unité introuvable : ${id}`);
    return this.domain.listEquipment(id);
  }

  @Post("equipment-parks/:id/items")
  @ApiReturns("EquipItem", { status: 201 })
  @RequirePermission("equipment:create")
  @RequireScope("equipment")
  @ApiOperation({ summary: "Ajouter un article — dans SON parc uniquement" })
  addParkItem(@Param("id") id: string, @Body() dto: CreateEquipDto, @CurrentUser() user: AuthUser) {
    const unit = this.domain.findUnit(id);
    if (!unit) throw new NotFoundException(`Unité introuvable : ${id}`);
    // Le libellé affiché reste celui de l'unité : jamais saisi par le client.
    // Le compte est passé pour le journal des mouvements (stock de départ).
    return this.domain.addEquipment(id, unit.nom, dto, user.username);
  }

  @Patch("equipment-parks/:id/items/:eid")
  @ApiReturns("EquipItem")
  @RequirePermission("equipment:update")
  @RequireScope("equipment")
  @ApiOperation({ summary: "Modifier un article — dans SON parc uniquement" })
  updateParkItem(@Param("id") id: string, @Param("eid") eid: string, @Body() dto: UpdateEquipDto, @CurrentUser() user: AuthUser) {
    // Un stock corrigé ici est inscrit au journal des mouvements comme une correction d'inventaire.
    const e = this.domain.updateEquipment(id, eid, dto, user.username);
    if (!e) throw new NotFoundException(`Article introuvable dans le parc ${id} : ${eid}`);
    return e;
  }

  @Delete("equipment-parks/:id/items/:eid")
  @ApiReturns("Ok")
  @RequirePermission("equipment:update")
  @RequireScope("equipment")
  @ApiOperation({ summary: "Sortir un article du parc", description: "Réservé au responsable du parc, dans le sien, et à l'Administration (403 sinon)." })
  removeParkItem(@Param("id") id: string, @Param("eid") eid: string, @CurrentUser() user: AuthUser) {
    assertRemover(user, "equipment:archive");
    if (!this.domain.removeEquipment(id, eid, user.username)) {
      throw new NotFoundException(`Article introuvable dans le parc ${id} : ${eid}`);
    }
    return { ok: true as const };
  }

  // --- morgue / registre DVI -------------------------------------------------
  // Lecture réservée au commandement et au responsable ; toute ÉCRITURE est
  // cantonnée au site dont le compte a la responsabilité.

  @Get("morgues")
  @ApiReturns("MorgueSite", { array: true })
  @RequirePermission("morgue:view")
  @ApiOperation({ summary: "Sites mortuaires" })
  morgues(@CurrentUser() user: AuthUser) {
    const reader = this.means.readerOf(user);
    return this.domain.listMorgues().filter((m) => reader.sees("morgue", m.id));
  }

  @Patch("morgues/:id")
  @ApiReturns("MorgueSite")
  @RequirePermission("morgue:update")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Mettre à jour un site mortuaire — le sien uniquement" })
  updateMorgue(@Param("id") id: string, @Body() dto: UpdateMorgueDto, @CurrentUser() user: AuthUser) {
    this.assertMayChangeSide(dto.side, user);
    const { lead, ...patch } = dto;
    const designe = this.leads.read(lead);
    const m = this.domain.updateMorgue(id, patch);
    if (!m) throw new NotFoundException(`Site mortuaire introuvable : ${id}`);
    return designe === undefined ? m : (this.domain.setLead("morgue", id, designe) as MorgueSite);
  }

  @Delete("morgues/:id")
  @ApiReturns("Ok")
  @RequirePermission("morgue:archive")
  @ApiOperation({
    summary: "Retirer un site mortuaire (audité) — seulement vide",
    description: "409 tant qu'il tient des corps au registre, qu'une morgue mobile est déployée, qu'il est engagé sur un incident ouvert, qu'il tient des personnes ou des véhicules, ou qu'un compte en est responsable.",
  })
  async removeMorgue(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return removalOutcome(await this.domain.removeEntity("morgue", id, user.username), "Site mortuaire", id);
  }

  @Get("morgues/:id/records")
  @ApiReturns("MortuaryRecord", { array: true })
  @RequirePermission("morgue:view")
  @ApiOperation({ summary: "Registre d'identification d'un site mortuaire" })
  mortuaryRecords(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    if (!this.domain.findMorgue(id) || !this.means.readerOf(user).sees("morgue", id)) throw new NotFoundException(`Site mortuaire introuvable : ${id}`);
    return this.domain.listMortuaryRecords(id);
  }

  @Post("morgues/:id/records")
  @ApiReturns("MortuaryRecord", { status: 201 })
  @RequirePermission("morgue:create")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Admettre un corps sous référence provisoire — dans SON site uniquement" })
  admitBody(@Param("id") id: string, @Body() dto: AdmitBodyDto, @CurrentUser() user: AuthUser) {
    if (!this.domain.findMorgue(id)) throw new NotFoundException(`Site mortuaire introuvable : ${id}`);
    return this.domain.admitBody(id, dto, user.username);
  }

  @Patch("morgues/:id/records/:rid")
  @ApiReturns("MortuaryRecord")
  @RequirePermission("morgue:update")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Faire évoluer un dossier d'identification — dans SON site uniquement, mot de passe exigé (step-up)" })
  @ApiResponse({ status: 403, description: "Mot de passe absent ou incorrect : le geste n'est pas signé." })
  updateMortuaryRecord(@Param("id") id: string, @Param("rid") rid: string, @Body() dto: UpdateMortuaryRecordDto, @CurrentUser() user: AuthUser) {
    // Identifier, corriger ou restituer engage la responsabilité de qui le
    // fait : le geste est signé par le mot de passe du compte, ici, côté
    // serveur — le masquage côté navigateur n'est pas un contrôle.
    const { password, ...patch } = dto;
    if (!this.users.verifyPassword(user.username, password)) throw new ForbiddenException("Mot de passe incorrect : la modification du dossier n'est pas signée.");
    const res = this.domain.updateMortuaryRecord(id, rid, patch, user.username);
    if (res.missing) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    // Violation d'un invariant du parcours DVI → 409 (règle métier, pas saisie).
    if (res.error) throw new ConflictException(res.error);
    if (!res.record) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    return res.record;
  }

  // --- service morgue : registre de tous les sites, morgues mobiles, chaîne de garde ---

  @Get("morgues/registry")
  @ApiReturns("MortuaryRecord", { array: true })
  @RequirePermission("morgue:view")
  @ApiOperation({ summary: "Registre mortuaire de tous les sites — par incident au besoin" })
  @ApiQuery({ name: "incidentId", required: false })
  mortuaryRegistry(@CurrentUser() user: AuthUser, @Query("incidentId") incidentId?: string) {
    const reader = this.means.readerOf(user);
    return this.domain.listMortuaryRegistry(incidentId || undefined).filter((r) => reader.sees("morgue", r.mid));
  }

  @Post("morgues")
  @ApiReturns("MorgueSite", { status: 201 })
  @RequirePermission("morgue:create")
  @ApiOperation({ summary: "Créer un site mortuaire fixe — de ville ou régional, rattaché à un établissement" })
  createMorgue(@Body() dto: CreateMorgueDto) {
    const res = this.domain.createMorgue({ ...dto, lead: this.leadOf(dto.lead) });
    if (res.error || !res.site) throw new NotFoundException(res.error);
    return res.site;
  }

  @Post("morgues/mobile")
  @ApiReturns("MorgueSite", { status: 201 })
  @RequirePermission("morgue:create")
  @ApiOperation({ summary: "Déployer une morgue mobile (conteneur réfrigéré) sur le terrain" })
  deployMobileMorgue(@Body() dto: DeployMobileMorgueDto, @CurrentUser() user: AuthUser) {
    return this.domain.deployMobileMorgue({ ...dto, lead: this.leadOf(dto.lead) }, user.username);
  }

  @Post("morgues/:id/recall")
  @ApiReturns("MorgueSite", { status: 201 })
  @RequirePermission("morgue:update")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Replier une morgue mobile — vide de tout corps" })
  recallMorgue(@Param("id") id: string) {
    const res = this.domain.recallMorgue(id);
    if (res.missing) throw new NotFoundException(`Site mortuaire introuvable : ${id}`);
    if (res.error) throw new ConflictException(res.error);
    if (!res.site) throw new NotFoundException(`Site mortuaire introuvable : ${id}`);
    return res.site;
  }

  @Post("morgues/:id/records/:rid/receive")
  @ApiReturns("MortuaryRecord", { status: 201 })
  @RequirePermission("morgue:update")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Confirmer la réception d'un corps transféré — dans SON site uniquement" })
  receiveBody(@Param("id") id: string, @Param("rid") rid: string, @CurrentUser() user: AuthUser) {
    const res = this.domain.receiveBody(id, rid, user.username);
    if (res.missing) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    if (res.error) throw new ConflictException(res.error);
    if (!res.record) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    return res.record;
  }

  @Post("morgues/:id/records/:rid/transfer")
  @ApiReturns("MortuaryRecord", { status: 201 })
  @RequirePermission("morgue:update")
  @RequireScope("morgue")
  @ApiOperation({ summary: "Transférer un corps vers un autre site mortuaire — depuis SON site uniquement" })
  transferBody(@Param("id") id: string, @Param("rid") rid: string, @Body() dto: TransferBodyDto, @CurrentUser() user: AuthUser) {
    const res = this.domain.transferBody(id, rid, dto.toMid, user.username, dto.note);
    if (res.missing) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    if (res.error) throw new ConflictException(res.error);
    if (!res.record) throw new NotFoundException(`Dossier introuvable dans ${id} : ${rid}`);
    return res.record;
  }

  /**
   * Dire qu'un site est militaire ou civil décide de qui le voit : son
   * responsable ne le change pas lui-même.
   */
  private assertMayChangeSide(side: unknown, user: AuthUser): void {
    if (side !== undefined && responsibilityOfRole(user.role)) {
      throw new ForbiddenException("Le côté militaire ou civil d'un site se change par ceux qui tiennent le réseau, pas par son responsable.");
    }
  }
}
