// ============================================================================
// ARGOS — adaptateur HTTP du domaine · incidents, sous-incidents, déploiements, comptes rendus, niveau d'alerte, types
//
// Issu de la découpe de l'ancien `domain.controller.ts` (60 routes, 12 services
// injectés, un seul fichier). Chaque contrôleur n'injecte que ce qu'il emploie ;
// les permissions et portées de chaque route sont INCHANGÉES — la suite de tests
// et `authz-coverage.spec.ts` en font foi.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiResponse, ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { AlertLevelDto, AssignMorgueDto, CreateVictimDto, PublishSitrepDto, RemindSitrepDto, CreateIncidentDto, CreateSubIncidentDto, RegisterIncidentTypeDto, ShareMeansDto, UpdateIncidentDto, UpdateSubIncidentDto, UpdateVictimDto, DeployPostDto } from "@/modules/domain/dto";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { AuditMeta, type AuditMetaSetter } from "@/common/decorators/audit-meta.decorator";
import { AssignmentsService, unitChange, type UnitChange } from "@/modules/domain/assignments.service";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import type { Incident, IncidentVictim, Sitrep, SitrepKind, SitrepView } from "@/modules/domain/domain.types";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { readsVictim, victimFor } from "@/modules/domain/names";
import { unitAssignmentRefusal } from "@/modules/domain/unit-assignment";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { DeploymentService } from "@/modules/domain/deployment.service";
import { IncidentTypesService } from "@/modules/domain/incident-types.service";
import { SubIncidentTypesService } from "@/modules/domain/sub-incident-types.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { UsersService } from "@/modules/iam/users.service";
import { accountName } from "@/modules/iam/account-name";
import type { Permission } from "@/shared/permissions";
import { isCollaborateurCivil, responsibilityOfRole } from "@/shared/responsibilities";
import { MEANS_KINDS, type MeansKind } from "@/shared/sides";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { BodyNotices } from "@/modules/domain/body-notices";
import { MeansNotices } from "@/modules/domain/means-notices";
import { ReportNotices } from "@/modules/domain/report-notices";
import { ReportReminders } from "@/modules/domain/report-reminders";
import { incidentReach } from "@/modules/domain/incident-reach";
import { ClosingService } from "@/modules/domain/closing.service";
import { CommandService } from "@/modules/domain/command.service";
import { DeclarationService } from "@/modules/domain/declaration.service";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

@ApiTags("domain")
@ApiBearerAuth()
@Controller()
export class IncidentsController {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly deployment: DeploymentService,
    private readonly incidentTypes: IncidentTypesService,
    private readonly subIncidentTypes: SubIncidentTypesService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    private readonly declaration: DeclarationService,
    private readonly means: MeansViewService,
    private readonly reportNotices: ReportNotices,
    private readonly reminders: ReportReminders,
    private readonly meansNotices: MeansNotices,
    private readonly bodies: BodyNotices,
    private readonly closing: ClosingService,
    private readonly assignments: AssignmentsService,
    private readonly command: CommandService,
  ) {}

  @Get("incident-types")
  @RequirePermission("incidents:view")
  @ApiReturns("IncidentTypeDef", { array: true })
  @ApiOperation({ summary: "Catalogue paramétrable des types d'incident (libellés FR/AR/EN + icônes)" })
  incidentTypesList() {
    return this.incidentTypes.list();
  }

  @Post("incident-types")
  @ApiReturns("IncidentTypeDef", { status: 201 })
  @RequirePermission("settings:update")
  @ApiOperation({ summary: "Enregistrer un nouveau type d'incident (Super Admin, audité)" })
  registerIncidentType(@Body() dto: RegisterIncidentTypeDto) {
    return this.incidentTypes.register(dto);
  }

  @Get("incidents")
  @ApiReturns("Incident", { array: true })
  @RequirePermission("incidents:view")
  @ApiOperation({
    summary: "Liste des incidents VISIBLES par le compte.",
    description:
      "Filtrée par la doctrine de visibilité (lot V-1) : le pays pour le COIA, l'état-major et le Ministère de " +
      "l'Intérieur, la région pour une place d'armes, un wali et le PC opérationnel, l'incident de déploiement pour le PC FAR et le PC tactique, les incidents " +
      "servis pour un responsable d'entité. Un rôle cantonné SANS affectation ne voit rien. Un compte civil ne lit pas " +
      "sur la fiche les moyens militaires que le PC FAR ne lui a pas partagés.",
  })
  incidents(@CurrentUser() user: AuthUser) {
    const reader = this.means.readerOf(user);
    return this.visibility.filterIncidents(this.domain.listIncidents(), this.scopeFor(user), this.entitiesOn).map((i) => this.means.incident(i, reader));
  }

  @Get("sitreps")
  // Le compte rendu est le volet « rendre compte » de la BOUCLE (ADR 0007),
  // pas un rapport d'incident : la ligne `reports` de la matrice ne comprend
  // aucun responsable d'entité, or ce sont précisément eux qui rendent compte.
  // Il suit donc la permission des missions.
  @RequirePermission("missions:view")
  @ApiReturns("SitrepList")
  @ApiOperation({ summary: "Comptes rendus de situation, du plus récent au plus ancien — ceux de son entité pour un responsable." })
  @ApiQuery({ name: "entityId", required: false })
  sitreps(@CurrentUser() user: AuthUser, @Query("entityId") entityId?: string) {
    return { sitreps: this.domain.listSitreps(entityId).filter(this.reportsRead(user)).map(this.reportShown(user)), cadenceMin: this.domain.sitrepCadence() };
  }

  @Get("sitreps/missing")
  @RequirePermission("missions:view")
  @ApiReturns("MissingSitreps")
  @ApiOperation({
    summary: "Entités EN RETARD de compte rendu.",
    description:
      "Le silence devient un signal : une entité sans compte rendu depuis plus que la cadence attendue " +
      "apparaît ici, ainsi que celles qui n'en ont jamais rendu (`overdueMin: -1`). Seules comptent les entités dont un compte répond. La cadence découle du " +
      "niveau d'alerte national — N1 quotidien, N2 8 h, N3 4 h, N4 horaire.",
  })
  missingSitreps(@CurrentUser() user: AuthUser) {
    return { missing: this.reminders.missing().filter(this.reportsRead(user)), cadenceMin: this.domain.sitrepCadence() };
  }

  @Post("sitreps/remind")
  @HttpCode(200)
  @RequirePermission("missions:create")
  @ApiReturns("MissingSitrepView")
  @ApiOperation({
    summary: "Relancer le responsable d'une entité en retard de compte rendu.",
    description: "Il reçoit une alerte qui ouvre son poste. La relance s'affiche pour tous ceux qui lisent les retards, et s'efface au compte rendu suivant.",
  })
  @ApiResponse({ status: 403, description: "Un responsable ne relance personne." })
  @ApiResponse({ status: 404, description: "Entité inconnue, ou que ce compte ne voit pas." })
  @ApiResponse({ status: 409, description: "Elle n'est pas en retard, ou vient d'être relancée." })
  remindSitrep(@Body() dto: RemindSitrepDto, @CurrentUser() user: AuthUser) {
    if (responsibilityOfRole(user.role)) throw new ForbiddenException("La relance revient à ceux qui conduisent.");
    const unknown = this.domain.missingEntity(dto.entityKind, dto.entityId);
    if (unknown || !this.reportsRead(user)(dto)) throw new NotFoundException(unknown ?? `Entité inconnue : ${dto.entityId}`);
    const late = this.reminders.remind(dto.entityKind, dto.entityId, user.username);
    if (!late) throw new ConflictException(`${this.domain.reporterName(dto)} n'est pas en retard de compte rendu.`);
    return late;
  }

  /** Le compte rendu avec ses noms, sans les opérations que ce compte ne voit pas. */
  private reportShown(user: AuthUser): (r: Sitrep) => SitrepView {
    const reach = incidentReach(user, this.domain, this.visibility);
    return ({ seeded: _seeded, ...r }) => ({
      ...r,
      ...(r.incidentIds ? { incidentIds: r.incidentIds.filter(reach) } : {}),
      nom: this.domain.reporterName(r),
      side: this.domain.sideOf(r.entityKind, r.entityId) ?? "military",
      byName: accountName(this.users, r.author),
    });
  }

  /** Un responsable lit les comptes rendus de son entité, la conduite ceux des moyens qu'elle voit. */
  private reportsRead(user: AuthUser): (r: { entityKind: SitrepKind; entityId: string }) => boolean {
    const kind = responsibilityOfRole(user.role);
    if (kind) {
      const own = user.scope?.[kind];
      return (r) => r.entityId === own;
    }
    const reader = this.means.readerOf(user);
    return (r) => reader.sees(r.entityKind, r.entityId);
  }

  @Post("sitreps")
  @RequirePermission("missions:create")
  @ApiReturns("SitrepView", { status: 201 })
  @ApiOperation({
    summary: "Publier un compte rendu — IMMUABLE et numéroté une fois publié.",
    description:
      "Trois champs saisis ; les chiffres de l'entité sont photographiés automatiquement. Un responsable rend compte de SON entité ; " +
      "la conduite peut inscrire celui qu'une entité lui donne de vive voix.",
  })
  @ApiResponse({ status: 403, description: "Responsable : ce n'est pas son entité." })
  @ApiResponse({ status: 404, description: "Entité inconnue, ou que ce compte ne voit pas." })
  publishSitrep(@Body() dto: PublishSitrepDto, @CurrentUser() user: AuthUser) {
    const kind = responsibilityOfRole(user.role);
    if (kind && (kind !== dto.entityKind || user.scope?.[kind] !== dto.entityId)) {
      throw new ForbiddenException("Un responsable rend compte de l'entité qui lui est affectée, et d'elle seule.");
    }
    const unknown = this.domain.missingEntity(dto.entityKind, dto.entityId);
    if (unknown || !this.means.readerOf(user).sees(dto.entityKind, dto.entityId)) throw new NotFoundException(unknown ?? `Entité inconnue : ${dto.entityId}`);
    const report = this.domain.publishSitrep({ ...dto, author: user.username });
    this.reportNotices.published(report);
    return this.reportShown(user)(report);
  }

  /**
   * Entités servant un incident : intervenants inscrits sur la fiche et unités
   * à qui un ordre l'assigne (les missions s'y inscrivent, `registerServing`).
   */
  private entitiesOn = (id: string): string[] => this.domain.entitiesOnIncident(id);

  @Get("alert-level")
  // Lue par TOUS les postes : le niveau s'affiche dans la barre haute quel que
  // soit le rôle, et il cadence les comptes rendus de chaque entité.
  @RequirePermission("alert_level:view")
  @ApiReturns("AlertLevel")
  @ApiOperation({ summary: "Niveau d'alerte national courant (1 à 4), et la décision qui l'a fixé." })
  alertLevel() {
    return this.domain.alertState();
  }

  @Patch("alert-level")
  @RequirePermission("alert_level:update")
  @ApiReturns("AlertLevel")
  @ApiOperation({
    summary: "Changer le niveau d'alerte national — décision de commandement.",
    description:
      "Le niveau cadence les comptes rendus attendus (SITREP) : N1 quotidien, N2 8 h, N3 4 h, N4 horaire. " +
      "Le changement porte sa raison ; il est inscrit au fil et au journal d'audit, et chaque compte en est alerté.",
  })
  setAlertLevel(@Body() dto: AlertLevelDto, @CurrentUser() user: AuthUser) {
    const from = this.domain.getAlertLevel();
    const state = this.domain.setAlertLevel(dto.level, user.username, accountName(this.users, user.username), dto.reason);
    if (state.level !== from) {
      const everyone = this.users.list("superadmin").filter((u) => u.status === "active" && u.matricule.toLowerCase() !== user.username.toLowerCase());
      this.notices.push(everyone.map((u) => u.matricule), {
        kind: "alert_level", level: state.level, from, byName: state.change?.byName ?? user.username, ...(state.change?.note ? { note: state.change.note } : {}),
      });
    }
    return state;
  }

  @Delete("incidents/:id")
  @ApiReturns("IncidentDeleted")
  @RequirePermission("incidents:delete")
  @ApiOperation({
    summary: "Supprimer définitivement un incident — SUPERADMIN uniquement.",
    description:
      "La matrice n'accorde `incidents:delete` à personne : seul le joker du Super Administrateur la détient. " +
      "L'archivage reste le geste par défaut de tous les autres rôles. La suppression cascade sur les " +
      "sous-incidents, les ordres (annulés avec motif puis effacés) et les canaux de l'incident.",
  })
  @ApiResponse({ status: 403, description: "Réservé au Super Administrateur." })
  @ApiResponse({ status: 404, description: "Incident inconnu." })
  async deleteIncident(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const inc = this.domain.listIncidents().find((i) => i.id === id);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    const res = await this.domain.deleteIncident(id, user.username);
    return { deleted: res.id, cascades: res.cascades };
  }

  @Post("incidents")
  @ApiReturns("Incident", { status: 201 })
  @RequirePermission("incidents:create")
  @ApiOperation({
    summary: "Déclarer un incident, ou ouvrir une mission (audité) — type validé contre le catalogue",
    description:
      "Déclarent : le COIA, l'état-major général, le chef du PC FAR et sa Cellule opérations, le Ministère de l'Intérieur. Les autres " +
      "signalent (`POST /signals`). Celui qui déclare garde l'incident sous les yeux : un PC FAR déjà activé conduit aussi celui qu'il déclare. " +
      "Le COIA est prévenu aussitôt : c'est lui qui active un PC FAR, et lui qui ouvre une mission sans incident. Nommer des unités sur la fiche, " +
      "c'est les affecter : COIA et PC FAR pour les militaires, PC opérationnel pour les civiles. Chacune reçoit son ordre aussitôt, et quitte l'incident qu'elle servait.",
  })
  @ApiResponse({ status: 400, description: "Type inconnu, unité inconnue, ou incident déclaré déjà clos." })
  @ApiResponse({ status: 409, description: "Une unité sert un autre incident sur ordre d'un niveau au-dessus, ou hors de portée : rien n'est déclaré." })
  @ApiResponse({ status: 403, description: "Des unités sont nommées sans le droit d'affecter, ou une mission est ouverte par un autre que le COIA." })
  async createIncident(@Body() dto: CreateIncidentDto, @CurrentUser() user: AuthUser) {
    if (!this.incidentTypes.isValid(dto.type)) {
      throw new BadRequestException(`Type d'incident inconnu : ${dto.type}`);
    }
    if (dto.st === "closed") throw new BadRequestException("Un incident se déclare ouvert : sa clôture se propose et se valide.");
    if (dto.nature === "mission" && (isCollaborateurCivil(user.role) || !holds(user, "command:create"))) {
      throw new ForbiddenException("Ouvrir une mission revient au COIA.");
    }
    this.assertInRegion(user, dto.region);
    const { joining } = await this.unitsMoved(undefined, dto.responders?.units, user);
    const inc = this.declaration.open(dto, user);
    await this.assignments.assign(inc.id, joining, user);
    return this.forReader(this.domain.findIncident(inc.id) ?? inc, user);
  }

  @Patch("incidents/:id")
  @ApiReturns("Incident")
  @RequirePermission("incidents:update")
  @ApiOperation({
    summary: "Modifier ou archiver un incident (audité)",
    description: "Une unité ajoutée à la fiche reçoit son ordre ; retirée, elle est relevée. Seul tranche celui qui l'a affectée, sa fonction ou un niveau au-dessus.",
  })
  @ApiResponse({ status: 409, description: "Le pas demandé n'est pas ouvert, l'opération est close, ou une unité est tenue par un niveau au-dessus." })
  async updateIncident(@Param("id") id: string, @Body() dto: UpdateIncidentDto, @CurrentUser() user: AuthUser) {
    // Archiver ou désarchiver est un droit à part (`incidents:archive`) : le
    // droit de modifier la fiche ne le donne pas.
    if (dto.archived !== undefined && user.permissions !== "*" && !user.permissions.includes("incidents:archive")) {
      throw new ForbiddenException("Permission requise : incidents:archive");
    }
    if (dto.type && !this.incidentTypes.isValid(dto.type)) {
      throw new BadRequestException(`Type d'incident inconnu : ${dto.type}`);
    }
    this.assertCanSee(id, user);
    if (dto.region) this.assertInRegion(user, dto.region);
    this.assertStatusStep(id, dto.st, dto.archived);
    if (dto.archived) await this.assertNothingLeft(id);
    // Ce que la fiche a tu à un civil n'est pas ce qu'il a retiré : on le remet
    // avant de comparer et d'écrire.
    const known = this.domain.findIncident(id);
    const before = known?.responders;
    const was = known?.sev;
    const patch = dto.responders ? { ...dto, responders: this.means.complete(dto.responders, before, this.means.readerOf(user)) } : dto;
    if (dto.militaryLosses) this.assertCountsSoldiers(user);
    const { joining, leaving } = await this.unitsMoved(known, patch.responders && unitsNamedOn({ ...known, responders: patch.responders }), user);
    await this.assignments.release(id, leaving, user);
    const inc = this.domain.updateIncident(id, patch);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    await this.assignments.assign(id, joining, user);
    if (dto.sev && inc.sev !== was) this.command.regraded(inc, user);
    return this.forReader(inc, user);
  }

  // --- bilan des victimes : décédés (identification préliminaire), blessés, disparus ---
  // Les intervenants affinent ce que la déclaration n'a compté qu'en nombre ;
  // un décédé affecté à une morgue y ouvre son dossier, réception à confirmer.
  // Le RBAC dit QUI peut affiner ; la visibilité (`assertCanSee`) dit SUR
  // QUEL incident — une cellule déployée n'affine que le sien, un responsable
  // d'hôpital ceux qui l'engagent. Des identités et des CNI sont en jeu.

  @Get("incidents/:id/victims")
  @ApiReturns("IncidentVictim", { array: true })
  @RequirePermission("victims:view")
  @ApiOperation({
    summary: "Victimes nommées d'un incident — dans son périmètre de visibilité",
    description:
      "Sans `identities:view`, la fiche vient sans le nom, la CNI ni la note (`namesHidden`), sauf ce que le compte a saisi et les personnes dirigées vers son hôpital ou sa morgue. " +
      "Un compte civil ne reçoit pas les militaires (`military`), comptés à part.",
  })
  victims(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.victimsRead(id, user).map((v) => victimFor(v, user));
  }

  @Post("incidents/:id/victims")
  @ApiReturns("IncidentVictim", { status: 201 })
  @RequirePermission("victims:create")
  @ApiOperation({ summary: "Ajouter une victime nommée (décédé, blessé, disparu) — dans son périmètre" })
  addVictim(@Param("id") id: string, @Body() dto: CreateVictimDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    if (dto.military !== undefined) this.assertCountsSoldiers(user);
    const v = this.domain.addVictim(id, dto, user.username);
    if (!v) throw new NotFoundException(`Incident inconnu : ${id}`);
    return v;
  }

  @Patch("incidents/:id/victims/:vid")
  @ApiReturns("IncidentVictim")
  @RequirePermission("victims:update")
  @ApiOperation({ summary: "Corriger une victime nommée — dans son périmètre" })
  updateVictim(@Param("id") id: string, @Param("vid") vid: string, @Body() dto: UpdateVictimDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.assertReadsVictim(id, vid, user);
    if (dto.military !== undefined) this.assertCountsSoldiers(user);
    const res = this.domain.updateVictim(id, vid, dto, user.username);
    if (res.error) throw new ConflictException(res.error);
    if (!res.victim) throw new NotFoundException(`Victime introuvable : ${vid}`);
    return victimFor(res.victim, user);
  }

  @Delete("incidents/:id/victims/:vid")
  @ApiReturns("Ok")
  @RequirePermission("victims:update")
  @ApiOperation({ summary: "Retirer une victime nommée — tant qu'elle n'est pas affectée à une morgue, dans son périmètre" })
  removeVictim(@Param("id") id: string, @Param("vid") vid: string, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.assertReadsVictim(id, vid, user);
    const res = this.domain.removeVictim(id, vid);
    if (res.missing) throw new NotFoundException(`Victime introuvable : ${vid}`);
    if (res.error) throw new ConflictException(res.error);
    return { ok: true as const };
  }

  @Post("incidents/:id/victims/:vid/morgue")
  @ApiReturns("IncidentVictim", { status: 201 })
  @RequirePermission("victims:update")
  @ApiOperation({ summary: "Affecter un décédé à une morgue : le dossier s'ouvre là-bas, réception à confirmer — dans son périmètre" })
  assignVictimMorgue(@Param("id") id: string, @Param("vid") vid: string, @Body() dto: AssignMorgueDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.victimRead(id, vid, user);
    const res = this.domain.assignVictimMorgue(id, vid, dto.mid, user.username);
    if (res.error) throw new ConflictException(res.error);
    if (!res.victim) throw new NotFoundException(`Victime introuvable : ${vid}`);
    if (res.record) this.bodies.announced(res.record, user.username);
    return victimFor(res.victim, user);
  }

  // Les sous-incidents arrivent avec l'incident : qui le lit doit pouvoir les nommer (ADR 0098).
  @Get("sub-incident-types")
  @RequirePermission("incidents:view")
  @ApiReturns("SubIncidentCatalog")
  @ApiOperation({ summary: "Catalogue des sous-types + mapping par type d'incident principal" })
  subIncidentTypesList() {
    return this.subIncidentTypes.list();
  }

  @Post("incidents/:id/sub-incidents")
  @ApiReturns("Incident", { status: 201 })
  @RequirePermission("subincidents:create")
  @ApiOperation({ summary: "Rattacher un sous-incident (aléa secondaire) à un incident (audité)" })
  async addSubIncident(@Param("id") id: string, @Body() dto: CreateSubIncidentDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    if (!this.subIncidentTypes.isValid(dto.type)) {
      throw new BadRequestException(`Sous-type inconnu : ${dto.type}`);
    }
    this.assertUnderWay(id);
    const current = this.domain.findIncident(id);
    const { joining } = await this.unitsMoved(current, current && dto.responders && [...unitsNamedOn(current), ...dto.responders.units], user);
    const inc = this.domain.addSubIncident(id, dto);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    await this.assignments.assign(id, joining, user);
    return this.forReader(inc, user);
  }

  @Patch("incidents/:id/sub-incidents/:subId")
  @ApiReturns("Incident")
  @RequirePermission("subincidents:update")
  @ApiOperation({
    summary: "Corriger un sous-incident : gravité, précision, lieu, bilan, intervenants (audité)",
    description: "Ce qui est omis ne change pas. Il garde son numéro et l'heure de son rattachement. Changer ses unités, c'est les affecter : la même règle que sur la fiche.",
  })
  @ApiResponse({ status: 404, description: "Incident ou sous-incident inconnu, ou hors périmètre." })
  @ApiResponse({ status: 409, description: "L'opération est close." })
  async updateSubIncident(@Param("id") id: string, @Param("subId") subId: string, @Body() dto: UpdateSubIncidentDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    if (dto.type && !this.subIncidentTypes.isValid(dto.type)) throw new BadRequestException(`Sous-type inconnu : ${dto.type}`);
    this.assertUnderWay(id);
    const current = this.domain.findIncident(id);
    const sub = current?.subIncidents?.find((s) => s.id === subId);
    if (!current || !sub) throw new NotFoundException(`Sous-incident inconnu : ${subId}`);
    const patch = dto.responders ? { ...dto, responders: this.means.complete(dto.responders, sub.responders, this.means.readerOf(user)) } : dto;
    const after = patch.responders && unitsNamedOn({ ...current, subIncidents: current.subIncidents?.map((s) => (s === sub ? { ...s, responders: patch.responders } : s)) });
    const { joining, leaving } = await this.unitsMoved(current, after, user);
    await this.assignments.release(id, leaving, user);
    const inc = this.domain.updateSubIncident(id, subId, patch);
    if (!inc) throw new NotFoundException(`Sous-incident inconnu : ${subId}`);
    await this.assignments.assign(id, joining, user);
    return this.forReader(inc, user);
  }

  @Delete("incidents/:id/sub-incidents/:subId")
  @ApiReturns("Incident")
  @RequirePermission("subincidents:archive")
  @ApiOperation({ summary: "Détacher un sous-incident (audité)" })
  @ApiResponse({ status: 409, description: "L'opération est close." })
  removeSubIncident(@Param("id") id: string, @Param("subId") subId: string, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.assertUnderWay(id);
    const inc = this.domain.removeSubIncident(id, subId);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    return this.forReader(inc, user);
  }

  // --- PARTAGE DES MOYENS MILITAIRES AVEC LES CIVILS ------------------------
  // « Rien, sauf ce que le PC FAR lui partage. » Le partage vaut pour un
  // incident et pour tous les comptes civils qui le voient ; il se retire.

  @Post("incidents/:id/shares")
  @ApiReturns("Incident", { status: 201 })
  @RequirePermission("unit_assignments:create")
  @ApiOperation({
    summary: "Partager un moyen militaire avec les civils de l'incident (COIA, PC FAR)",
    description: "Sans partage, un compte civil ne voit pas ce moyen : ni sur la fiche, ni sur la carte, ni dans les registres. Sans effet s'il est déjà partagé.",
  })
  @ApiResponse({ status: 400, description: "Le moyen est civil : les civils le voient déjà." })
  @ApiResponse({ status: 403, description: "Un compte civil ne partage pas un moyen militaire." })
  @ApiResponse({ status: 404, description: "Incident ou moyen inconnu." })
  shareMeans(@Param("id") id: string, @Body() dto: ShareMeansDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.assertMayShare(user);
    const side = this.domain.sideOf(dto.kind, dto.id);
    if (!side) throw new NotFoundException(`Moyen inconnu : ${dto.id}`);
    if (side === "civil") throw new BadRequestException("Ce moyen est civil : les comptes civils le voient déjà.");
    const already = this.domain.findIncident(id)?.shares?.some((s) => s.kind === dto.kind && s.id === dto.id);
    const inc = this.domain.shareMeans(id, dto.kind, dto.id, user.username);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    const name = this.domain.listMeansNames().find((m) => m.kind === dto.kind && m.id === dto.id)?.nom ?? dto.id;
    if (!already) this.meansNotices.tell("shared", { kind: dto.kind, id: dto.id, name }, id, user.username);
    return inc;
  }

  @Delete("incidents/:id/shares/:kind/:means")
  @ApiReturns("Incident")
  @RequirePermission("unit_assignments:update")
  @ApiOperation({ summary: "Ne plus partager un moyen militaire avec les civils de l'incident (COIA, PC FAR)" })
  unshareMeans(@Param("id") id: string, @Param("kind") kind: string, @Param("means") means: string, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    this.assertMayShare(user);
    if (!(MEANS_KINDS as readonly string[]).includes(kind)) throw new BadRequestException(`Nature de moyen inconnue : ${kind}`);
    const inc = this.domain.unshareMeans(id, kind as MeansKind, means);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    return inc;
  }

  // --- DÉPLOIEMENT DES POSTES (lot V-2) -------------------------------------
  //
  // Armer une opération est un acte de commandement, pas une modification de
  // fiche : il a un auteur, il retire l'officier de l'opération précédente, et
  // il décide de ce que cet officier VERRA (doctrine V-1). D'où trois routes
  // dédiées plutôt qu'un champ noyé dans `PATCH /iam/users/:id`.
  //
  // Trois contrôles : `incidents:update` (le RBAC), la visibilité de l'incident,
  // puis qui désigne qui (`mayDeploy`) — le COIA compose le PC FAR et installe
  // le PC tactique avec son chef, le chef du PC tactique complète ses équipes. Un chef non déployé ne voit aucune opération et ne peut s'y
  // déployer lui-même : le geste vient d'en haut, ou de l'incident qu'il vient
  // de déclarer.

  @Get("incidents/:id/deployments")
  @ApiReturns("DeployedPost", { array: true })
  @RequirePermission("incidents:view")
  @ApiOperation({
    summary: "Postes déployés sur cette opération.",
    description: "Visible par qui voit déjà l'incident — la section « Postes déployés » de la fiche.",
  })
  @ApiResponse({ status: 404, description: "Incident inconnu ou hors de la portée du compte." })
  listDeployments(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.deployment.listDeployed(id, user.role);
  }

  @Get("deployable-posts")
  @ApiReturns("DeployablePost", { array: true })
  @RequirePermission("incidents:update")
  @ApiOperation({
    summary: "Comptes déployables, avec leur affectation courante.",
    description:
      "Renvoie AUSSI l'opération que chaque compte sert déjà : le commandement doit voir qui il " +
      "s'apprête à retirer d'ailleurs avant de cliquer, et non le découvrir après.",
  })
  listDeployablePosts(@CurrentUser() user: AuthUser) {
    return this.deployment.listDeployable(user.role);
  }

  @Post("incidents/:id/deployments")
  @ApiReturns("DeploymentChange", { status: 201 })
  @RequirePermission("incidents:update")
  @ApiOperation({
    summary: "Déployer un poste sur l'opération.",
    description:
      "UN SEUL incident à la fois : le compte est retiré de l'opération qu'il servait, et ce retrait " +
      "figure dans le fil et dans le journal d'audit. Refusé si l'opération est close ou archivée, ou " +
      "si le compte n'occupe pas un poste déployable.",
  })
  @ApiResponse({ status: 400, description: "Le compte n'occupe pas un poste déployable." })
  @ApiResponse({ status: 403, description: "Ce compte ne relève pas de la désignation de celui qui le déploie." })
  @ApiResponse({ status: 404, description: "Incident ou compte inconnu." })
  @ApiResponse({ status: 409, description: "Opération close ou archivée." })
  deployPost(
    @Param("id") id: string,
    @Body() dto: DeployPostDto,
    @CurrentUser() user: AuthUser,
    @AuditMeta() audit: AuditMetaSetter,
  ) {
    this.assertCanSee(id, user);
    const res = this.deployment.deploy(id, dto.matricule, user.username, user.role, {
      seat: { ...(dto.role ? { role: dto.role } : {}), ...(dto.postId ? { postId: dto.postId } : {}) },
    });
    audit({ deployed: res.matricule, onto: res.incidentId, withdrawnFrom: res.previousIncidentId, changed: res.changed });
    return res;
  }

  @Delete("incidents/:id/deployments/:matricule")
  @ApiReturns("DeploymentChange")
  @RequirePermission("incidents:update")
  @ApiOperation({
    summary: "Retirer un poste de l'opération, et le remplacer du même geste.",
    description:
      "Le compte perd sa portée : il ne voit plus aucun incident tant qu'il n'est pas redéployé. " +
      "Avec `successor`, un autre officier reprend aussitôt sa fonction, dans le même PC. Les deux sont prévenus, et leur chef.",
  })
  @ApiQuery({ name: "successor", required: false, description: "Matricule de celui qui reprend la fonction." })
  @ApiResponse({ status: 400, description: "Le compte retiré ne tient aucune fonction d'un PC, ou son remplaçant ne tient pas ce poste." })
  @ApiResponse({ status: 404, description: "Incident ou compte inconnu." })
  @ApiResponse({ status: 409, description: "Ce compte n'est pas déployé sur cette opération." })
  withdrawPost(
    @Param("id") id: string,
    @Param("matricule") matricule: string,
    @CurrentUser() user: AuthUser,
    @AuditMeta() audit: AuditMetaSetter,
    @Query("successor") successor?: string,
  ) {
    this.assertCanSee(id, user);
    const res = this.command.relieve(id, matricule, { username: user.username, role: user.role }, successor?.trim() || undefined);
    audit({ withdrawn: res.matricule, from: res.incidentId, ...(res.successor ? { successor: res.successor } : {}) });
    return res;
  }

  /**
   * Portée du compte courant — doctrine de visibilité (lot V-1).
   *
   * Résolue à CHAQUE requête depuis le rôle et les affectations de la session,
   * jamais depuis la requête : un client ne peut pas revendiquer une portée.
   */
  private scopeFor(user: AuthUser) {
    return this.visibility.scopeOfUser(user.role, user.scope, (kind, id) => this.domain.regionOfEntity(kind, id));
  }

  /** Un compte régional qui rangerait la fiche hors de sa région ne la reverrait plus. */
  private assertInRegion(user: AuthUser, region: string): void {
    const scope = this.scopeFor(user);
    if (scope.kind !== "region" || scope.region === region) return;
    throw new ForbiddenException(
      scope.region
        ? `Votre poste tient la région ${scope.region} : un incident en ${region} relève du sien.`
        : "Aucune région n'est affectée à ce compte : contactez l'administrateur.",
    );
  }

  /** La clôture se propose et se valide (`/closure`), la réouverture se motive : ni l'une ni l'autre n'est une correction de fiche. */
  private assertStatusStep(id: string, next: Incident["st"] | undefined, archived: boolean | undefined): void {
    const inc = this.domain.findIncident(id);
    const now = inc?.st;
    if (archived && now && now !== "closed") throw new ConflictException("Un incident s'archive une fois clos.");
    if (!next || !now || next === now) return;
    if (next === "closed") throw new ConflictException("Un incident ne se clôt pas en modifiant sa fiche : la clôture se propose, puis une autre personne la valide.");
    if (now === "closed") throw new ConflictException("Un incident clos se rouvre avec un motif, par ceux qui valident la clôture.");
  }

  /** Un sous-incident détaille une opération en cours : close, sa fiche ne bouge plus. */
  private assertUnderWay(id: string): void {
    const inc = this.domain.findIncident(id);
    if (inc && (inc.st === "closed" || inc.archived)) throw new ConflictException(`${id} est clos : rouvrez l'incident pour y détailler une suite.`);
  }

  /** Archivé, un incident quitte les écrans : ce qui tient encore pour lui (un abri plein, un barrage) y serait avec lui sans suite (ADR 0061). */
  private async assertNothingLeft(id: string): Promise<void> {
    const left = await this.closing.standing(id);
    if (left.length === 0) return;
    const named = left.slice(0, 3).map((e) => e.label).join(", ");
    throw new ConflictException(`${id} s'archive quand plus rien ne sert pour lui. Il reste : ${named}${left.length > 3 ? ` et ${left.length - 3} autres` : ""}.`);
  }

  /**
   * Nommer une unité sur la fiche d'un incident, c'est l'y AFFECTER : la même
   * règle que pour un ordre (`unit-assignment.ts`), et la même suite
   * (ADR 0071). Un autre compte peut déclarer et corriger la fiche, pas changer
   * les unités de l'opération. Tout est vérifié avant le premier geste.
   */
  private async unitsMoved(inc: Incident | undefined, after: readonly string[] | undefined, user: AuthUser): Promise<UnitChange> {
    const before = inc ? unitsNamedOn(inc) : [];
    const change = unitChange(before, after ?? before);
    const moved = [...change.joining, ...change.leaving];
    if (moved.length === 0) return change;
    for (const unit of user.permissions === "*" ? [] : moved) {
      const refusal = unitAssignmentRefusal(user, unit, this.domain);
      if (refusal) throw new ForbiddenException(refusal);
    }
    if (inc) this.assertUnderWay(inc.id);
    await this.assignments.check(change, inc?.id, user);
    return change;
  }

  /** On ne corrige ni ne retire une fiche dont on ne lit pas le nom : on l'effacerait sans le savoir. */
  private assertReadsVictim(id: string, vid: string, user: AuthUser): void {
    if (!readsVictim(this.victimRead(id, vid, user), user)) throw new ForbiddenException("Cette fiche porte un nom que votre fonction ne lit pas : demandez la correction à ceux qui le lisent.");
  }

  /** Les victimes nommées que ce compte lit : un civil ne reçoit pas les militaires, comptés à part (ADR 0050). */
  private victimsRead(id: string, user: AuthUser): IncidentVictim[] {
    const all = this.domain.listVictims(id);
    return this.means.isCivil(user) ? all.filter((v) => !v.military) : all;
  }

  private victimRead(id: string, vid: string, user: AuthUser): IncidentVictim {
    const v = this.victimsRead(id, user).find((x) => x.id === vid);
    if (!v) throw new NotFoundException(`Victime introuvable : ${vid}`);
    return v;
  }

  /** Les pertes militaires se comptent du côté militaire. */
  private assertCountsSoldiers(user: AuthUser): void {
    if (this.means.isCivil(user)) throw new ForbiddenException("Les pertes militaires se comptent du côté militaire.");
  }

  /** Partager est un geste militaire : le PC opérationnel affecte ses unités, il ne montre pas celles des autres. */
  private assertMayShare(user: AuthUser): void {
    if (this.means.isCivil(user)) throw new ForbiddenException("Le partage d'un moyen militaire revient au COIA et au PC FAR.");
  }

  /** La fiche telle que ce compte la lit. */
  private forReader(inc: Incident, user: AuthUser): Incident {
    return this.means.incident(inc, this.means.readerOf(user));
  }

  /**
   * L'incident est-il dans la portée de ce compte ? Renvoie 404 et non 403 :
   * répondre « interdit » confirmerait l'existence d'une opération que le compte
   * n'a pas à connaître.
   */
  private assertCanSee(id: string, user: AuthUser): void {
    const inc = this.domain.listIncidents().find((i) => i.id === id);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    if (!this.visibility.canSeeIncident(inc, this.scopeFor(user), this.entitiesOn)) {
      throw new NotFoundException(`Incident inconnu : ${id}`);
    }
  }
}
