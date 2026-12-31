// ============================================================================
// IRIS — adaptateur HTTP des hôpitaux de campagne
//
// Module `hospinet` de la matrice, comme les établissements et leurs
// services. Lire : `hospinet:view` (le réseau ouvert, et les hôpitaux de
// campagne d'un établissement, repliés compris). Déployer : `hospinet:create` ;
// modifier, déclarer l'occupation, replier, rouvrir : `hospinet:update` ;
// retirer une fiche saisie par erreur : `hospinet:archive`.
//
// Les routes d'écriture portent l'identifiant de l'ÉTABLISSEMENT : le
// ScopeGuard cantonne un Responsable Hôpital au sien sans lire la fiche,
// comme pour les services de soins.
//
// Un hôpital de campagne AUTONOME (ADR 0034) n'a pas d'établissement : ses
// routes sont `/field-hospitals` (déployer), `/field-hospitals/standalone`
// (les lire, repliés compris) et `/field-hospitals/:fid` (modifier, retirer).
// Il n'appartient à aucun Responsable Hôpital : seuls y écrivent les comptes
// qui tiennent le réseau entier (cellules logistiques, Administration).
//
// Le Responsable d'un hôpital de campagne (ADR 0040) lit et tient LE SIEN,
// rattaché ou non, par `/field-hospitals/:fid/record` ; il n'écrit sur aucun
// autre, ni sur l'établissement de rattachement.
//
// Dès qu'il est nommé, il est seul à tenir la fiche (ADR 0048) : lits,
// occupation, position, spécialités. Les autres comptes la replient, la
// rouvrent, lui désignent un directeur ou changent son réseau.
//
// L'auteur est le compte de la session, l'heure celle du serveur. Les
// écritures sont journalisées par l'intercepteur d'audit global.
// ============================================================================
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { RequireScope } from "@/common/decorators/require-scope.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { responsibilityOfRole } from "@/shared/responsibilities";
import {
  FieldHospitalsService,
  type FieldBoardView,
  type FieldHospital,
  type FieldReader,
  type FieldRecordView,
} from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldConflictError, FieldNotFoundError, FieldValidationError } from "@/modules/field-hospitals/domain/field-hospital";
import { FieldDeploymentChangeDto, FieldHospitalChangeDto, NewFieldHospitalDto } from "@/modules/field-hospitals/http/dto";
import { LeadsService } from "@/modules/domain/leads.service";
import { sideOfHospitalKind } from "@/shared/sides";
import { HospitalDeathDto } from "@/modules/domain/dto";
import { DeathsService } from "@/modules/domain/deaths.service";
import type { MortuaryRecord } from "@/modules/domain/domain.types";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach, servingForReader } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import type { FieldInput } from "@/modules/field-hospitals/domain/field-hospital";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof FieldValidationError) throw new BadRequestException(e.message);
    if (e instanceof FieldNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof FieldConflictError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("field-hospitals")
@ApiBearerAuth()
@Controller()
export class FieldHospitalsController {
  constructor(
    private readonly fields: FieldHospitalsService,
    private readonly leads: LeadsService,
    private readonly means: MeansViewService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly deaths: DeathsService,
  ) {}

  /** Le tableau sans les hôpitaux de campagne militaires qu'un compte civil ne voit pas, ni l'opération hors de sa portée. */
  private visible(board: FieldBoardView, user: AuthUser): FieldBoardView {
    const reader = this.means.readerOf(user);
    const reach = this.reach(user);
    return { ...board, fieldHospitals: board.fieldHospitals.filter((f) => reader.sees("field_hospital", f.id)).map((f) => servingForReader(f, reach)) };
  }

  private one(record: FieldRecordView, user: AuthUser): FieldRecordView {
    return { ...record, field: servingForReader(record.field, this.reach(user)) };
  }

  private reach(user: AuthUser): (incidentId: string) => boolean {
    return incidentReach(user, this.domain, this.visibility);
  }

  /**
   * La saisie, son directeur lu dans le registre des comptes (ADR 0035) : un
   * matricule inconnu refuse le geste (400) avant toute écriture.
   */
  private input(dto: NewFieldHospitalDto | FieldHospitalChangeDto | FieldDeploymentChangeDto, user: AuthUser): FieldInput {
    const { lead, ...rest } = dto;
    if (dto.incidentId) this.assertOperation(dto.incidentId, user);
    const designe = this.leads.read(lead);
    return designe === undefined ? rest : { ...rest, lead: designe };
  }

  /** Une opération en cours, que ce compte voit : on ne rattache pas à un identifiant deviné. */
  private assertOperation(id: string, user: AuthUser): void {
    if (!this.reach(user)(id)) throw new NotFoundException(`Incident inconnu : ${id}`);
    const inc = this.domain.findIncident(id);
    if (inc?.st === "closed" || inc?.archived) throw new ConflictException(`${id} est clos : un hôpital de campagne sert une opération en cours.`);
  }

  /**
   * Ce qu'un compte écrit sur la fiche d'un autre : son état, son directeur,
   * l'opération qu'il sert. Le reste revient à qui la tient, et le réseau, qui
   * décide du côté, à l'Administration.
   */
  private assertWrites(user: AuthUser, fid: string, dto: FieldHospitalChangeDto): void {
    this.means.assertMaintains(user, "field_hospital", fid);
    const side = this.means.sideOf("field_hospital", fid);
    if (side && dto.kind !== undefined && sideOfHospitalKind(dto.kind) !== side) this.means.assertChangesSide(user);
    const above: readonly string[] = ["statut", "kind", "lead", "incidentId"];
    if (Object.entries(dto).some(([key, value]) => value !== undefined && !above.includes(key))) this.means.assertKeepsField(user, fid);
  }

  /**
   * Ce que le compte peut faire sur CET établissement : le droit de la
   * matrice, et, pour un Responsable Hôpital, seulement s'il s'agit du sien.
   */
  private readerOf(user: AuthUser, hid: string): FieldReader {
    const kind = responsibilityOfRole(user.role);
    const mine = kind ? kind === "hospital" && user.scope?.hospital === hid : this.means.maintains(user, this.means.sideOf("hospital", hid));
    return {
      username: user.username,
      keeps: (fid) => this.means.keepsField(user, fid),
      canDeploy: mine && holds(user, "field_deployment:create"),
      canEdit: mine && holds(user, "hospinet:update"),
      canRemove: mine && holds(user, "hospinet:archive"),
    };
  }

  @Get("field-hospitals")
  @ApiReturns("FieldHospital", { array: true })
  @RequirePermission("hospinet:view")
  @ApiOperation({
    summary: "Hôpitaux de campagne ouverts de la station (opérationnels ou en montée en puissance), par nom",
    description: "Les repliés ne figurent pas ici : ils restent sur la fiche de leur établissement.",
  })
  network(@CurrentUser() user: AuthUser): FieldHospital[] {
    const reader = this.means.readerOf(user);
    const reach = this.reach(user);
    return this.fields.network().filter((f) => reader.sees("field_hospital", f.id)).map((f) => servingForReader(f, reach));
  }

  /**
   * Ce que le compte peut faire sur les hôpitaux de campagne AUTONOMES : le
   * droit de la matrice, sauf pour un responsable, cantonné à son entité.
   */
  private standaloneReader(user: AuthUser): FieldReader {
    const free = !responsibilityOfRole(user.role);
    return {
      username: user.username,
      keeps: (fid) => this.means.keepsField(user, fid),
      canDeploy: free && holds(user, "field_deployment:create"),
      canEdit: free && holds(user, "hospinet:update"),
      canRemove: free && holds(user, "hospinet:archive"),
    };
  }

  /** Un responsable d'entité n'écrit pas sur les hôpitaux de campagne autonomes par cette voie : le sien a sa fiche. */
  private refuseScoped(user: AuthUser): void {
    if (responsibilityOfRole(user.role)) {
      throw new ForbiddenException("Un hôpital de campagne autonome n'est rattaché à aucun établissement : il revient aux cellules logistiques, à l'Administration et à son propre responsable.");
    }
  }

  @Get("field-hospitals/standalone")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Hôpitaux de campagne autonomes (sans établissement de rattachement), repliés compris, avec ce que le compte peut y faire" })
  standalone(@CurrentUser() user: AuthUser): FieldBoardView {
    return this.visible(this.fields.standaloneBoard(this.standaloneReader(user)), user);
  }

  /**
   * Le droit de la matrice ; pour un responsable, seulement sur l'hôpital de
   * campagne qui lui est affecté, ou sur ceux que son établissement a déployés
   * (qu'il modifie par la route de cet établissement). Celui qui déploie sans
   * tenir de fiche, le COIA, suit ce qu'il a déployé (ADR 0072) : il le replie,
   * le rouvre, le rattache, sans rien écrire de ses lits.
   */
  private recordReader(user: AuthUser, fid: string): FieldReader {
    const kind = responsibilityOfRole(user.role);
    const parent = this.fields.parentIdOf(fid);
    const deployed = kind === "hospital" && parent !== "" && user.scope?.hospital === parent;
    const mine = kind ? deployed || (kind === "field_hospital" && user.scope?.field_hospital === fid) : this.means.maintains(user, this.means.sideOf("field_hospital", fid));
    const writes = holds(user, "hospinet:update");
    return {
      username: user.username,
      keeps: (fid) => writes && this.means.keepsField(user, fid),
      canDeploy: false,
      canEdit: mine && (writes || (!kind && holds(user, "field_deployment:create"))),
      canRemove: (!kind || deployed) && holds(user, "hospinet:archive"),
    };
  }

  @Get("field-hospitals/:fid/record")
  @ApiReturns("FieldRecordView")
  @RequirePermission("hospinet:view")
  @ApiOperation({
    summary: "Un hôpital de campagne, rattaché ou autonome, avec son historique — le sien pour son responsable",
    description:
      "Pour ceux qui tiennent le réseau, `canEdit` vaut le droit de la matrice ; un responsable ne modifie que celui qui lui est affecté. `field.canKeep` dit si le compte en écrit aussi les lits : celui qui déploie sans tenir de fiche n'a que l'état, l'opération servie et le directeur.",
  })
  record(@Param("fid") fid: string, @CurrentUser() user: AuthUser): FieldRecordView {
    if (!this.means.readerOf(user).sees("field_hospital", fid)) throw new NotFoundException(`Hôpital de campagne introuvable : ${fid}`);
    return this.one(run(() => this.fields.record(fid, this.recordReader(user, fid))), user);
  }

  @Patch("field-hospitals/:fid/record")
  @ApiReturns("FieldRecordView")
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({
    summary: "Tenir un hôpital de campagne : ses champs, son occupation, son état (replier, rouvrir)",
    description: "409 s'il est replié (seule la réouverture passe), si le nom est pris, ou s'il reste des patients au repli ; 400 si l'occupation dépasse la capacité.",
  })
  @ApiResponse({ status: 403, description: "Responsable d'une autre entité, ou hôpital de campagne qui a son responsable : lui seul en déclare le contenu." })
  updateRecord(@Param("fid") fid: string, @Body() dto: FieldHospitalChangeDto, @CurrentUser() user: AuthUser): FieldRecordView {
    this.assertWrites(user, fid, dto);
    return this.one(run(() => this.fields.updateRecord(fid, this.input(dto, user), this.recordReader(user, fid))), user);
  }

  @Patch("field-hospitals/:fid/deployment")
  @ApiReturns("FieldRecordView")
  @RequirePermission("field_deployment:create")
  @ApiOperation({
    summary: "Suivre un hôpital de campagne qu'on déploie : le replier, le rouvrir, le rattacher à une opération, désigner son directeur",
    description: "Pour ceux qui déploient, le COIA compris (ADR 0072). Les lits, l'occupation et la position reviennent à ceux qui le tiennent. 409 s'il reste des patients au repli.",
  })
  @ApiResponse({ status: 403, description: "Responsable d'une entité : le sien a sa fiche, ceux de son établissement passent par l'établissement." })
  followDeployment(@Param("fid") fid: string, @Body() dto: FieldDeploymentChangeDto, @CurrentUser() user: AuthUser): FieldRecordView {
    if (responsibilityOfRole(user.role)) {
      throw new ForbiddenException("Un responsable suit ses hôpitaux de campagne depuis sa fiche ou celle de son établissement.");
    }
    this.assertWrites(user, fid, dto);
    return this.one(run(() => this.fields.updateRecord(fid, this.input(dto, user), this.recordReader(user, fid))), user);
  }

  @Post("field-hospitals/:fid/deceased")
  @HttpCode(201)
  @ApiReturns("MortuaryRecord", { status: 201 })
  @RequirePermission("hospinet:update")
  @RequireScope("field_hospital", "fid")
  @ApiOperation({
    summary: "Décès dans un hôpital de campagne : annoncer le transfert du corps vers un site mortuaire",
    description: "Celui qui le tient. Avec `incidentId`, la personne compte dans le bilan de l'opération. Un blessé suivi au tri se confie par `/triage/victims/:id/morgue`.",
  })
  @ApiResponse({ status: 409, description: "Hôpital replié, morgue pleine ou fermée, référence déjà prise." })
  declareDeath(@Param("fid") fid: string, @Body() dto: HospitalDeathDto, @CurrentUser() user: AuthUser): MortuaryRecord {
    this.means.assertMaintains(user, "field_hospital", fid);
    this.means.assertKeepsField(user, fid);
    const field = this.domain.findField(fid);
    if (!field) throw new NotFoundException(`Hôpital de campagne introuvable : ${fid}`);
    if (!field.open) throw new ConflictException(`${field.nom} est replié : il n'a plus de patients.`);
    const record = this.deaths.declare({ kind: "field_hospital", id: fid, label: field.nom }, dto, user);
    // Le patient ne tient plus de lit ; la prochaine déclaration fait foi.
    this.fields.shift(fid, -1);
    return record;
  }

  @Post("field-hospitals")
  @HttpCode(201)
  @ApiReturns("FieldBoardView", { status: 201 })
  @RequirePermission("field_deployment:create")
  @ApiOperation({
    summary: "Déployer un hôpital de campagne autonome, sans établissement de rattachement",
    description: "409 si le nom est déjà porté par un hôpital de campagne de la station. Refusé à un Responsable Hôpital (403).",
  })
  @ApiResponse({ status: 403, description: "Responsable Hôpital : un hôpital autonome n'est pas le sien." })
  deployStandalone(@Body() dto: NewFieldHospitalDto, @CurrentUser() user: AuthUser): FieldBoardView {
    this.refuseScoped(user);
    // Un compte civil déploie un hôpital de campagne civil ; sans précision, un militaire en déploie un militaire.
    const kind = this.means.sideToCreate(user, dto.kind && sideOfHospitalKind(dto.kind), "military") === "civil" ? "civ_field" : "mil_field";
    return run(() => this.visible(this.fields.deployStandalone({ ...this.input(dto, user), kind }, this.standaloneReader(user)), user));
  }

  @Patch("field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:update")
  @ApiOperation({
    summary: "Modifier un hôpital de campagne autonome : ses champs, son occupation, ou son état (replier, rouvrir)",
    description: "404 si ce n'est pas un hôpital de campagne autonome (un rattaché se modifie par son établissement) ; 409 et 400 comme pour un rattaché.",
  })
  updateStandalone(@Param("fid") fid: string, @Body() dto: FieldHospitalChangeDto, @CurrentUser() user: AuthUser): FieldBoardView {
    this.refuseScoped(user);
    this.assertWrites(user, fid, dto);
    return run(() => this.visible(this.fields.updateStandalone(fid, this.input(dto, user), this.standaloneReader(user)), user));
  }

  @Delete("field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:archive")
  @ApiOperation({ summary: "Retirer la fiche d'un hôpital de campagne autonome saisie par erreur" })
  removeStandalone(@Param("fid") fid: string, @CurrentUser() user: AuthUser): FieldBoardView {
    this.refuseScoped(user);
    return run(() => this.visible(this.fields.removeStandalone(fid, this.standaloneReader(user)), user));
  }

  @Get("hospitals/:id/field-hospitals")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:view")
  @ApiOperation({ summary: "Hôpitaux de campagne d'un établissement, repliés compris, avec leur historique et ce que le compte peut y faire" })
  board(@Param("id") id: string, @CurrentUser() user: AuthUser): FieldBoardView {
    if (!this.means.readerOf(user).sees("hospital", id)) throw new NotFoundException(`Établissement introuvable : ${id}`);
    return run(() => this.visible(this.fields.board(id, this.readerOf(user, id)), user));
  }

  @Post("hospitals/:id/field-hospitals")
  @HttpCode(201)
  @ApiReturns("FieldBoardView", { status: 201 })
  @RequirePermission("field_deployment:create")
  @RequireScope("hospital")
  @ApiOperation({
    summary: "Déployer un hôpital de campagne rattaché à un établissement — le sien pour un Responsable Hôpital",
    description: "409 si le nom est déjà porté par un hôpital de campagne de la station.",
  })
  @ApiResponse({ status: 403, description: "Responsable Hôpital : ce n'est pas son établissement, ou aucun ne lui est affecté." })
  deploy(@Param("id") id: string, @Body() dto: NewFieldHospitalDto, @CurrentUser() user: AuthUser): FieldBoardView {
    this.means.assertMaintains(user, "hospital", id);
    if (dto.kind) this.means.sideToCreate(user, sideOfHospitalKind(dto.kind), "military");
    return run(() => this.visible(this.fields.deploy(id, this.input(dto, user), this.readerOf(user, id)), user));
  }

  @Patch("hospitals/:id/field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:update")
  @RequireScope("hospital")
  @ApiOperation({
    summary: "Modifier un hôpital de campagne : ses champs, son occupation, ou son état (replier, rouvrir)",
    description:
      "404 s'il n'est pas rattaché à cet établissement ; 409 s'il est replié (seule la réouverture passe), si le nom est pris, ou s'il reste des patients au repli ; 400 si l'occupation dépasse la capacité.",
  })
  update(
    @Param("id") id: string,
    @Param("fid") fid: string,
    @Body() dto: FieldHospitalChangeDto,
    @CurrentUser() user: AuthUser,
  ): FieldBoardView {
    this.assertWrites(user, fid, dto);
    return run(() => this.visible(this.fields.update(id, fid, this.input(dto, user), this.readerOf(user, id)), user));
  }

  @Delete("hospitals/:id/field-hospitals/:fid")
  @ApiReturns("FieldBoardView")
  @RequirePermission("hospinet:archive")
  @RequireScope("hospital")
  @ApiOperation({ summary: "Retirer la fiche d'un hôpital de campagne saisie par erreur (un repli se fait par l'état)" })
  remove(@Param("id") id: string, @Param("fid") fid: string, @CurrentUser() user: AuthUser): FieldBoardView {
    return run(() => this.visible(this.fields.remove(id, fid, this.readerOf(user, id)), user));
  }
}
