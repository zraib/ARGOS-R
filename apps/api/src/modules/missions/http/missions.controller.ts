// ============================================================================
// ARGOS — adaptateur HTTP des missions
//
// Rôle unique : traduire HTTP ↔ cas d'usage. Il valide la forme (DTO), appelle
// `MissionService`, et convertit les erreurs de DOMAINE en codes HTTP. Aucune
// règle métier ici : si une condition d'acceptation se décidait dans ce
// fichier, elle serait à la mauvaise place.
//
// TROIS GARDES DISTINCTES, et c'est voulu :
//  1. `@RequirePermission` — le RBAC dit si ce RÔLE peut toucher aux missions
//     (default-deny, appliqué côté serveur) ;
//  2. la doctrine (`mayIssue`) — « l'affectation d'une unité se fait à partir du
//     COIA ou PC FAR, la mise en œuvre au niveau du PC TACTIQUE » ; le PC
//     opérationnel affecte les unités civiles (`shared/sides.ts`) ; un incident
//     hors de portée est inconnu (404) ;
//  3. le domaine — la règle de boucle dit si CET ACTEUR peut faire CE geste
//     sur CETTE mission (seul le destinataire accepte ; seule la fonction qui a
//     donné l'ordre, ou un niveau au-dessus, tranche et annule). Elle rend 403,
//     comme un refus d'autorisation, car c'en est un.
//
// Les mutations sont journalisées par l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Role } from "@/shared/permissions";
import { PCT_ROLES, responsibilityOfRole } from "@/shared/responsibilities";
import { unitAssignmentRefusal } from "@/modules/domain/unit-assignment";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { civilReads } from "@/modules/missions/application/mission-means";
import { MissionService, type MissionList, type MissionView } from "@/modules/missions/application/mission.service";
import {
  isMissionKind,
  isMissionState,
  type MissionActor,
  type MissionSnapshot,
} from "@/modules/missions/domain/mission";
import {
  MissionActorError,
  MissionNotFoundError,
  MissionTransitionError,
  MissionValidationError,
  UnitHeldError,
} from "@/modules/missions/domain/mission-errors";
import { ImpedimentDecisionDto, IssueMissionDto, MilestoneDto, RadioDto, ReasonDto } from "@/modules/missions/http/dto";

/**
 * Construit l'acteur du domaine depuis la session. L'entité vient de la portée
 * ABAC résolue côté serveur à chaque requête — jamais du corps de la requête :
 * un client ne peut pas revendiquer être le destinataire d'une mission.
 */
function actorOf(user: AuthUser): MissionActor {
  const kind = responsibilityOfRole(user.role);
  return {
    userId: user.username,
    role: user.role,
    ...(kind && user.scope?.[kind] ? { entity: user.scope[kind] } : {}),
  };
}

/** « La mise en œuvre de cette unité se fait au niveau du PC tactique » : son chef et ses trois équipes (réponse 50). */
const EMPLOYERS: readonly Role[] = [...PCT_ROLES, "admin", "superadmin"];

@ApiTags("missions")
@ApiBearerAuth()
@Controller("missions")
export class MissionsController {
  constructor(
    private readonly missions: MissionService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get()
  @ApiReturns("MissionList")
  @RequirePermission("missions:view")
  @ApiOperation({
    summary: "Missions des incidents que le compte voit (filtres : incident, nature, état, encore ouvertes).",
    description: "Celles qui lui sont adressées ou qu'il a émises y figurent toujours, même si l'incident est sorti de sa portée.",
  })
  @ApiQuery({ name: "incidentId", required: false })
  @ApiQuery({ name: "kind", required: false, description: "order · task · resource_request" })
  @ApiQuery({ name: "state", required: false })
  @ApiQuery({ name: "openOnly", required: false, type: Boolean })
  async list(
    @CurrentUser() user: AuthUser,
    @Query("incidentId") incidentId?: string,
    @Query("kind") kind?: string,
    @Query("state") state?: string,
    @Query("openOnly") openOnly?: string,
  ): Promise<MissionList> {
    const found = await this.missions.list({
      ...(incidentId ? { incidentId } : {}),
      ...(isMissionKind(kind) ? { kind } : {}),
      ...(isMissionState(state) ? { state } : {}),
      ...(openOnly === "true" ? { openOnly: true } : {}),
    });
    return { missions: this.view(found.filter(this.readerOf(user)), user) };
  }

  /** Chaque mission avec les gestes offerts à ce compte : l'écran ne montre qu'eux. */
  private view(missions: readonly MissionSnapshot[], user: AuthUser): MissionView[] {
    const me = actorOf(user);
    const sees = incidentReach(user, this.domain, this.visibility);
    const employs = EMPLOYERS.includes(user.role);
    const writes = user.permissions === "*" || user.permissions.includes("missions:update");
    return missions.map((m) => (writes ? this.missions.viewFor(m, me, { reaches: sees(m.incidentId), employs }) : { ...m, gestures: [] }));
  }

  /**
   * Ce compte lit-il cette mission ? L'incident est dans sa portée, ou la boucle
   * est la sienne. Un civil n'y lit pas celles d'un moyen militaire qu'il ne voit pas.
   */
  private readerOf(user: AuthUser): (m: MissionSnapshot) => boolean {
    const sees = incidentReach(user, this.domain, this.visibility);
    const me = actorOf(user);
    const means = this.means.readerOf(user);
    const reads = (m: MissionSnapshot) => !means.civil || civilReads(m, means.sees);
    return (m) => (sees(m.incidentId) && reads(m)) || this.missions.concerns(m, me);
  }

  @Get("inbox")
  @ApiReturns("MissionList")
  @RequirePermission("missions:view")
  @ApiOperation({
    summary: "Missions ouvertes attendant un geste de moi.",
    description:
      "Ce que l'écran « Ordres reçus » affiche et ce que compte la pastille de la barre haute. " +
      "Le destinataire est résolu depuis la session (rôle + entité affectée), jamais depuis la requête.",
  })
  async inbox(@CurrentUser() user: AuthUser): Promise<MissionList> {
    return { missions: this.view((await this.missions.inbox(actorOf(user))).filter(this.readerOf(user)), user) };
  }

  @Get("outbox")
  @ApiReturns("MissionList")
  @RequirePermission("missions:view")
  @ApiOperation({ summary: "Missions ouvertes que j'ai émises — le suivi de mes ordres et de mes demandes." })
  async outbox(@CurrentUser() user: AuthUser): Promise<MissionList> {
    return { missions: this.view((await this.missions.outbox(actorOf(user))).filter(this.readerOf(user)), user) };
  }

  @Get(":id")
  @ApiReturns("MissionSnapshot")
  @RequirePermission("missions:view")
  @ApiOperation({ summary: "Une mission par son identifiant." })
  @ApiResponse({ status: 404, description: "Mission introuvable." })
  async byId(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const mission = await this.run(() => this.missions.byId(id));
    if (!this.readerOf(user)(mission)) throw new NotFoundException(`Mission introuvable : ${id}`);
    return mission;
  }

  @Post()
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:create")
  @ApiOperation({
    summary: "Émettre une mission (affectation, mise en œuvre, demande de moyen).",
    description:
      "Le destinataire devra l'accepter. Une unité militaire ne refuse pas, elle signale un empêchement ; une unité civile ou de la Gendarmerie Royale peut refuser. `order` affecte une unité à l'incident " +
      "(COIA et PC FAR pour un moyen militaire, PC opérationnel pour un moyen civil) ; `task` met en œuvre une unité déjà affectée (PC tactique). Un collaborateur civil demande, il n'ordonne pas. Une demande de moyen passe par `POST /dispatch/requests`. " +
      "Une unité qui sert déjà un autre incident en change si l'émetteur tranche sur l'ordre qui la tient : le COIA l'emporte sur le PC FAR, qui est prévenu. " +
      "L'émetteur est toujours le compte de la session.",
  })
  @ApiResponse({ status: 400, description: "Corps invalide ou nature de mission inconnue." })
  @ApiResponse({ status: 403, description: "Ce rôle n'affecte pas, ou n'ordonne pas." })
  @ApiResponse({ status: 404, description: "Incident inconnu ou hors de la portée du compte." })
  @ApiResponse({ status: 409, description: "Mise en œuvre d'une unité qui n'est pas affectée à cet incident ; unité déjà affectée, ou tenue par un ordre d'un niveau au-dessus." })
  async issue(@Body() dto: IssueMissionDto, @CurrentUser() user: AuthUser) {
    const me = actorOf(user);
    await this.assertMayIssue(dto, user);
    return this.run(() =>
      this.missions.issue(
        {
          incidentId: dto.incidentId,
          label: dto.label,
          to: dto.to,
          // Émetteur déduit de la session : un client ne se déclare pas
          // émetteur d'une boucle qu'il n'ouvre pas.
          from: { role: me.role, userId: me.userId, ...(me.entity ? { entity: me.entity } : {}) },
          payload: dto.payload as never,
        },
        me.userId,
        incidentReach(user, this.domain, this.visibility),
      ),
    );
  }

  /** La doctrine d'émission : qui affecte, qui met en œuvre, sur quel incident. */
  private async assertMayIssue(dto: IssueMissionDto, user: AuthUser): Promise<void> {
    const incident = this.domain.findIncident(dto.incidentId);
    if (!incident || !incidentReach(user, this.domain, this.visibility)(dto.incidentId)) {
      throw new NotFoundException(`Incident inconnu : ${dto.incidentId}`);
    }
    if (incident.st === "closed" || incident.archived) throw new ConflictException(`${incident.id} est clos : on n'y envoie plus personne. S'il reprend, il se rouvre d'abord.`);
    const { kind, unitId } = dto.payload;
    // Une demande de moyen a sa file, où le PC compétent répond (ADR 0043) ; les
    // boucles de cette nature déjà ouvertes restent lisibles et se closent.
    if (kind === "resource_request") {
      throw new BadRequestException("Une demande de moyen passe par la file de répartition : POST /dispatch/requests.");
    }
    if (kind !== "order" && kind !== "task") return;
    if (kind === "order") {
      const refusal = unitAssignmentRefusal(user, unitId ?? "", this.domain);
      if (refusal) throw new ForbiddenException(refusal);
      return;
    }
    if (!EMPLOYERS.includes(user.role)) {
      throw new ForbiddenException("Mettre une unité en œuvre revient au PC tactique : son chef et ses équipes.");
    }
    const assigned =
      unitsNamedOn(incident).includes(unitId ?? "") ||
      (await this.missions.list({ incidentId: incident.id, kind: "order", openOnly: true })).some((m) => m.payload.kind === "order" && m.payload.unitId === unitId);
    if (!assigned) {
      throw new ConflictException(`${unitId ?? "Cette unité"} n'est pas affectée à ${incident.id} : le COIA, le PC FAR ou, pour une unité civile, le PC opérationnel l'y affecte d'abord.`);
    }
  }

  @Post(":id/accept")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Accuser réception — réservé au destinataire." })
  @ApiResponse({ status: 403, description: "Vous n'êtes pas le destinataire de cette mission." })
  @ApiResponse({ status: 409, description: "Transition impossible dans l'état courant." })
  async accept(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.run(() => this.missions.accept(id, actorOf(user)));
  }

  @Post(":id/decline")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Refuser avec motif — réservé au destinataire, et à une unité civile ou de la Gendarmerie Royale." })
  @ApiResponse({ status: 400, description: "Motif manquant." })
  @ApiResponse({ status: 403, description: "Vous n'êtes pas le destinataire de cette mission, ou l'ordre est militaire : il ne se refuse pas." })
  async decline(@Param("id") id: string, @Body() dto: ReasonDto, @CurrentUser() user: AuthUser) {
    return this.run(() => this.missions.decline(id, actorOf(user), dto.reason));
  }

  @Post(":id/impediment")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Signaler un empêchement, avec son motif — réservé au destinataire.", description: "L'ordre tient tant que celui qui a affecté l'unité n'a pas tranché. L'unité qui reprend l'exécution lève l'empêchement." })
  @ApiResponse({ status: 400, description: "Motif manquant, ou mission qui n'est pas un ordre à une unité." })
  @ApiResponse({ status: 403, description: "Vous n'êtes pas le destinataire de cette mission." })
  @ApiResponse({ status: 409, description: "Un empêchement attend déjà une décision, ou la mission est close." })
  async impede(@Param("id") id: string, @Body() dto: ReasonDto, @CurrentUser() user: AuthUser) {
    return this.run(() => this.missions.impede(id, actorOf(user), dto.reason));
  }

  @Post(":id/impediment/decision")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Trancher sur un empêchement : maintenir l'ordre avec une consigne, ou relever l'unité.", description: "Celui qui a affecté l'unité, sa fonction, ou un niveau au-dessus." })
  @ApiResponse({ status: 400, description: "Ordre maintenu sans consigne." })
  @ApiResponse({ status: 403, description: "Ce compte ne tranche pas sur cet ordre." })
  @ApiResponse({ status: 404, description: "Mission introuvable ou hors de la portée du compte." })
  @ApiResponse({ status: 409, description: "Aucun empêchement n'attend de décision." })
  async decide(@Param("id") id: string, @Body() dto: ImpedimentDecisionDto, @CurrentUser() user: AuthUser) {
    await this.assertReads(id, user);
    return this.run(() => this.missions.decide(id, actorOf(user), dto.verdict, dto.note));
  }

  @Post(":id/arrival")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Confirmer l'arrivée d'une unité sur zone — réservé au PC tactique." })
  @ApiResponse({ status: 403, description: "Seul le PC tactique confirme une arrivée." })
  @ApiResponse({ status: 404, description: "Mission introuvable ou hors de la portée du compte." })
  @ApiResponse({ status: 409, description: "L'unité n'a pas accusé réception, ou son arrivée est déjà confirmée." })
  async confirmArrival(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    if (!EMPLOYERS.includes(user.role)) throw new ForbiddenException("Confirmer l'arrivée d'une unité revient au PC tactique : son chef et ses équipes.");
    await this.assertReads(id, user);
    return this.run(() => this.missions.confirmArrival(id, user.username));
  }

  @Post(":id/radio")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({
    summary: "Noter ce qu'une unité sans compte a répondu à la radio : reçu, en route, sur zone, fini.",
    description: "Celui qui a donné l'ordre, sa fonction, un niveau au-dessus, ou le PC tactique. L'étape est nommée : deux postes qui notent la même réponse n'en font pas avancer deux. Une unité dont un compte en service est responsable répond elle-même.",
  })
  @ApiResponse({ status: 403, description: "Un compte tient cette unité, ou ce compte n'a pas à noter cette réponse." })
  @ApiResponse({ status: 404, description: "Mission introuvable ou hors de la portée du compte." })
  @ApiResponse({ status: 409, description: "Cette réponse n'est plus attendue." })
  async relay(@Param("id") id: string, @Body() dto: RadioDto, @CurrentUser() user: AuthUser) {
    await this.assertReads(id, user);
    return this.run(() => this.missions.relay(id, actorOf(user), dto.step, EMPLOYERS.includes(user.role)));
  }

  /** Une mission hors de la portée du compte est inconnue, comme en lecture. */
  private async assertReads(id: string, user: AuthUser): Promise<void> {
    const mission = await this.run(() => this.missions.byId(id));
    if (!this.readerOf(user)(mission)) throw new NotFoundException(`Mission introuvable : ${id}`);
  }

  @Post(":id/milestone")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Franchir un jalon (en route, sur zone, relève) — réservé au destinataire." })
  @ApiResponse({ status: 403, description: "Vous n'êtes pas le destinataire de cette mission." })
  @ApiResponse({ status: 409, description: "La mission doit d'abord être acceptée." })
  async milestone(@Param("id") id: string, @Body() dto: MilestoneDto, @CurrentUser() user: AuthUser) {
    return this.run(() => this.missions.milestone(id, actorOf(user), dto.key));
  }

  @Post(":id/complete")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Rendre compte de la mission accomplie — réservé au destinataire." })
  @ApiResponse({ status: 403, description: "Vous n'êtes pas le destinataire de cette mission." })
  async complete(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.run(() => this.missions.complete(id, actorOf(user)));
  }

  @Post(":id/cancel")
  @ApiReturns("MissionSnapshot", { status: 201 })
  @RequirePermission("missions:update")
  @ApiOperation({ summary: "Annuler avec motif — réservé à celui qui l'a émise, à sa fonction, ou à un niveau au-dessus." })
  @ApiResponse({ status: 400, description: "Motif manquant." })
  @ApiResponse({ status: 403, description: "Ce compte ne tranche pas sur cette mission." })
  async cancel(@Param("id") id: string, @Body() dto: ReasonDto, @CurrentUser() user: AuthUser) {
    await this.assertReads(id, user);
    return this.run(() => this.missions.cancel(id, actorOf(user), dto.reason));
  }

  /**
   * Traduit les erreurs de domaine en réponses HTTP. C'est la SEULE frontière
   * où le métier devient du protocole — le service et l'agrégat ignorent tout
   * de HTTP.
   */
  private async run<T>(op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (e) {
      if (e instanceof MissionNotFoundError) throw new NotFoundException(e.message);
      if (e instanceof MissionActorError) throw new ForbiddenException(e.message);
      if (e instanceof MissionTransitionError || e instanceof UnitHeldError) throw new ConflictException(e.message);
      if (e instanceof MissionValidationError) throw new BadRequestException(e.message);
      throw e;
    }
  }
}
