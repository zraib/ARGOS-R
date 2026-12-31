// ============================================================================
// ARGOS — adaptateur HTTP du domaine · dispositif militaire et clôture (ADR 0042)
//
//   Demander, activer, installer, terminer un PC : `command`.
//   Proposer, renvoyer, valider une clôture, rouvrir : `closure`.
//   Lire ce que l'opération tient encore : `standing` (ADR 0061).
//
// La permission dit QUI, la visibilité dit SUR QUEL incident ; les règles du
// dispositif sont dans `command.rules.ts`.
// ============================================================================

import { Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { ClosingService, STANDING_SCOPES } from "@/modules/domain/closing.service";
import { CommandService } from "@/modules/domain/command.service";
import { DomainService } from "@/modules/domain/domain.service";
import type { Incident } from "@/modules/domain/domain.types";
import { ActivateCommandDto, CommandNoteDto, TacticalTeamDto } from "@/modules/domain/dto";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { isCollaborateurCivil } from "@/shared/responsibilities";

@ApiTags("domain")
@ApiBearerAuth()
@Controller("incidents/:id")
export class CommandController {
  constructor(
    private readonly command: CommandService,
    private readonly closing: ClosingService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get("standing")
  @ApiReturns("StandingItem", { array: true })
  @RequirePermission("dash_incident:view")
  @ApiOperation({
    summary: "Ce que l'opération tient encore, et ce qu'il en advient à la clôture",
    description:
      "`blocks` : empêche de clore (des blessés attendent) ; `ends` : la clôture y met fin (unités relevées, demandes et convois annulés) ; " +
      "`stays` : reste après elle (abris, hôpitaux de campagne, barrages). Avec `of=far`, la même question pour le PC FAR qui se retire : " +
      "`blocks`, un tracé militaire encore en place ; `ends`, les unités et convois militaires ; `stays`, ce que reprennent le PC opérationnel et le COIA ; " +
      "les autres opérations qu'il conduit y sont, nommées. Un compte civil ne lit rien des moyens militaires qui ne lui sont pas partagés.",
  })
  @ApiQuery({ name: "of", required: false, enum: STANDING_SCOPES, description: "`operation` par défaut" })
  async standing(@Param("id") id: string, @CurrentUser() user: AuthUser, @Query("of") of?: string) {
    this.assertCanSee(id, user);
    return this.closing.present(of === "far" ? await this.command.heldByFar(id) : await this.closing.standing(id), this.means.readerOf(user));
  }

  @Post("command/request")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("command:create")
  @ApiOperation({
    summary: "Demander le dispositif militaire (Ministère de l'Intérieur)",
    description: "Le COIA est alerté aussitôt : lui seul compose le PC FAR et installe le PC tactique.",
  })
  @ApiResponse({ status: 409, description: "Déjà demandé, déjà activé, ou incident clos." })
  request(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.request(id, user, dto.note), user);
  }

  @Post("command")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("command:create")
  @ApiOperation({
    summary: "Activer un PC FAR pour cet incident (COIA)",
    description:
      "Compose le PC FAR — son chef au moins — ou confie l'incident au PC FAR déjà activé pour un autre. Le PC tactique s'installe dans le même " +
      "geste. Chaque officier désigné est déployé sur l'incident et alerté.",
  })
  @ApiResponse({ status: 400, description: "Ni chef ni PC FAR désigné, un compte qui ne tient pas ce poste, ou le même à deux postes." })
  @ApiResponse({ status: 403, description: "Un collaborateur civil demande le dispositif, il ne le compose pas." })
  @ApiResponse({ status: 409, description: "Un PC FAR conduit déjà cet incident, ou il est clos." })
  activate(@Param("id") id: string, @Body() dto: ActivateCommandDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    if (isCollaborateurCivil(user.role)) {
      throw new ForbiddenException("Le COIA compose le PC FAR : demandez-lui le dispositif.");
    }
    if (dto.leadId) this.assertCanSee(dto.leadId, user);
    return this.read(this.command.activate(id, dto, user), user);
  }

  @Post("command/tactical")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("command:update")
  @ApiOperation({ summary: "Installer un PC tactique, avec son chef et sa zone (COIA, chef du PC FAR)" })
  @ApiResponse({ status: 409, description: "Aucun PC FAR actif, ou zone déjà tenue." })
  tactical(@Param("id") id: string, @Body() dto: TacticalTeamDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.installTactical(id, dto, user), user);
  }

  @Post("command/end-proposal")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("command:update")
  @ApiOperation({ summary: "Proposer la fin du PC FAR (son chef) : le COIA décide" })
  proposeEnd(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.proposeEnd(id, user, dto.note), user);
  }

  @Post("command/end")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("command:create")
  @ApiOperation({
    summary: "Mettre fin au PC FAR (COIA)",
    description: "Ses officiers et ceux du PC tactique quittent l'opération, et celles qu'il conduisait en plus. Sans proposition de son chef, le motif est obligatoire.",
  })
  @ApiResponse({ status: 403, description: "Un collaborateur civil ne met pas fin à un PC FAR." })
  @ApiResponse({ status: 409, description: "Aucun PC FAR actif ; ou l'opération est close et un tracé militaire est encore en place." })
  async end(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    if (isCollaborateurCivil(user.role)) throw new ForbiddenException("Le COIA met fin à un PC FAR.");
    return this.read(await this.command.end(id, user, dto.note), user);
  }

  @Post("closure/proposal")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("closure:create")
  @ApiOperation({ summary: "Proposer la clôture de l'incident (PC tactique, PC FAR, opérations du PC opérationnel, Ministère de l'Intérieur), avec l'état du terrain" })
  proposeClosure(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.proposeClosure(id, user, dto.note), user);
  }

  @Post("closure/refusal")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("closure:update")
  @ApiOperation({ summary: "Renvoyer une clôture proposée, avec ce qui reste à faire" })
  refuseClosure(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.refuseClosure(id, user, dto.note), user);
  }

  @Post("closure")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("closure:update")
  @ApiOperation({
    summary: "Valider la clôture (COIA, état-major général, Ministère de l'Intérieur)",
    description:
      "Toujours à deux : une proposition d'abord, et celui qui l'a faite ne la valide pas. Les unités sont alors relevées, ce qui n'a pas commencé " +
      "s'annule, et les responsables de ce qui servait l'opération sont prévenus.",
  })
  @ApiResponse({ status: 409, description: "Clôture non proposée, proposée par la même personne, incident déjà clos, ou blessés encore en attente ou en route." })
  async close(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(await this.command.close(id, user, dto.note), user);
  }

  @Post("reopening")
  @HttpCode(200)
  @ApiReturns("Incident")
  @RequirePermission("closure:update")
  @ApiOperation({ summary: "Rouvrir un incident clos, avec un motif" })
  reopen(@Param("id") id: string, @Body() dto: CommandNoteDto, @CurrentUser() user: AuthUser) {
    this.assertCanSee(id, user);
    return this.read(this.command.reopen(id, user, dto.note), user);
  }

  private read(inc: Incident, user: AuthUser): Incident {
    return this.means.incident(inc, this.means.readerOf(user));
  }

  /** 404 et non 403 : « interdit » confirmerait l'existence d'une opération que le compte n'a pas à connaître. */
  private assertCanSee(id: string, user: AuthUser): void {
    if (!this.domain.findIncident(id) || !incidentReach(user, this.domain, this.visibility)(id)) {
      throw new NotFoundException(`Incident inconnu : ${id}`);
    }
  }
}
