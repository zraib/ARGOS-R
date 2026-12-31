// ============================================================================
// IRIS — adaptateur HTTP du triage de masse et de l'évacuation
//
// Lire : `triage:view`. Ouvrir un point de tri, enregistrer une victime :
// `triage:create`. Retrier, demander un lit, faire avancer une victime,
// renommer, fermer ou rouvrir un point : `triage:update`. Répondre à une
// demande de lit, confirmer une arrivée, annoncer un décès : `triage:view`, et
// répondre de l'établissement — le service le vérifie. Retirer une fiche ou un point vide :
// `triage:delete` (le seul Super Administrateur). L'auteur est le compte de
// la session, l'heure celle du serveur. Les écritures sont journalisées par
// l'intercepteur d'audit global.
// ============================================================================

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";
import { DomainService } from "@/modules/domain/domain.service";
import { farActive } from "@/modules/domain/command.rules";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { TriageService, type TriageBoardView, type TriageReader } from "@/modules/triage/application/triage.service";
import type { BedOption } from "@/modules/triage/domain/beds";
import { TriageAccessError, TriageNotFoundError, TriageStateError, TriageValidationError } from "@/modules/triage/domain/triage";
import { AskBedDto, BedAnswerDto, EntrustBodyDto, MoveDto, NewPointDto, NewVictimDto, PointChangeDto, RetriageDto } from "@/modules/triage/http/dto";
import { responsibilityOfRole } from "@/shared/responsibilities";

function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof TriageValidationError) throw new BadRequestException(e.message);
    if (e instanceof TriageNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof TriageStateError) throw new ConflictException(e.message);
    if (e instanceof TriageAccessError) throw new ForbiddenException(e.message);
    throw e;
  }
}

@ApiTags("triage")
@ApiBearerAuth()
@Controller("triage")
export class TriageController {
  constructor(
    private readonly triage: TriageService,
    private readonly means: MeansViewService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
  ) {}

  /** Le compte tel que le triage le connaît : ses droits, sa portée, l'établissement dont il répond. */
  private readerOf(user: AuthUser): TriageReader {
    const means = this.means.readerOf(user);
    const kind = responsibilityOfRole(user.role);
    const site = kind === "hospital" || kind === "field_hospital" ? kind : undefined;
    const held = site && user.scope?.[site];
    return {
      username: user.username,
      // Un responsable qui n'a pas encore d'entité ne tient rien.
      canRecord: holds(user, "triage:create") && (!kind || !!held),
      canUpdate: holds(user, "triage:update") && (!kind || !!held),
      canDelete: holds(user, "triage:delete"),
      civil: means.civil,
      ...(site && held ? { site: { kind: site, id: held } } : {}),
      reaches: incidentReach(user, this.domain, this.visibility),
      sees: (k, id) => means.sees(k, id),
      leads: (incidentId) => {
        const incident = means.civil ? this.domain.findIncident(incidentId) : undefined;
        return !incident || !farActive(incident);
      },
    };
  }

  /** Joue le geste et rend le tableau ; un civil n'y lit pas le nom des moyens militaires (ADR 0041). */
  private play(user: AuthUser, gesture: (reader: TriageReader) => TriageBoardView): TriageBoardView {
    return this.means.readerOf(user).mask(run(() => gesture(this.readerOf(user))));
  }

  @Get()
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:view")
  @ApiOperation({
    summary: "Tableau du triage : points de tri et fiches des victimes",
    description: "Les points des incidents que le compte voit ; pour le responsable d'un établissement, aussi les victimes à qui son lit est demandé ou réservé. `gestures` dit ce que le compte peut faire de chaque fiche.",
  })
  board(@CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.view(r));
  }

  @Post("points")
  @HttpCode(201)
  @ApiReturns("TriageBoardView", { status: 201 })
  @RequirePermission("triage:create")
  @ApiOperation({
    summary: "Ouvrir un point de tri pour un incident, ou à l'entrée de son hôpital de campagne",
    description: "Sans `incidentId` ni `fieldHospitalId`, le point sert le seul choix de `opensFor` s'il n'y en a qu'un ; sinon 400. 409 si un point ouvert porte déjà ce nom.",
  })
  openPoint(@Body() dto: NewPointDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.openPoint(dto, r));
  }

  @Patch("points/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Renommer, fermer ou rouvrir un point de tri" })
  changePoint(@Param("id") id: string, @Body() dto: PointChangeDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.changePoint(id, dto, r));
  }

  @Delete("points/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:delete")
  @ApiOperation({ summary: "Retirer un point ouvert par erreur — 409 s'il a des fiches ; Super Administrateur seulement" })
  removePoint(@Param("id") id: string, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.removePoint(id, r));
  }

  @Post("victims")
  @HttpCode(201)
  @ApiReturns("TriageBoardView", { status: 201 })
  @RequirePermission("triage:create")
  @ApiOperation({ summary: "Enregistrer une victime triée — 409 si l'étiquette est déjà prise ou le point fermé" })
  record(@Body() dto: NewVictimDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.record(dto, r));
  }

  @Post("victims/:id/retriage")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Retrier une victime qui n'est pas encore à l'hôpital — 409 une fois admise ou laissée libre" })
  retriage(@Param("id") id: string, @Body() dto: RetriageDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.retriage(id, dto, r));
  }

  @Get("victims/:id/beds")
  @ApiReturns("BedOption", { array: true })
  @RequirePermission("triage:update")
  @ApiOperation({
    summary: "Où envoyer cette victime : les établissements qui ont un lit libre, le plus indiqué d'abord",
    description: "D'abord un hôpital militaire pour un militaire ; depuis un hôpital de campagne, d'abord son établissement de rattachement ; puis le service demandé, la réanimation pour une urgence absolue, et la distance.",
  })
  beds(@Param("id") id: string, @CurrentUser() user: AuthUser): BedOption[] {
    return run(() => this.triage.optionsFor(id, this.readerOf(user)));
  }

  @Post("victims/:id/bed")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({
    summary: "Demander un lit pour une victime ; remplace une demande restée sans réponse",
    description: "L'établissement répond. Si personne n'y a de compte, le lit est réservé tout de suite, sur sa dernière déclaration. 409 sans lit libre.",
  })
  askBed(@Param("id") id: string, @Body() dto: AskBedDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.askBed(id, dto, r));
  }

  @Post("victims/:id/bed/answer")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:view")
  @ApiOperation({ summary: "Réserver le lit demandé, ou refuser en disant pourquoi — le responsable de l'établissement sollicité" })
  answerBed(@Param("id") id: string, @Body() dto: BedAnswerDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.answerBed(id, dto, r));
  }

  @Delete("victims/:id/bed")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:update")
  @ApiOperation({ summary: "Retirer la demande de lit, ou rendre le lit réservé, avant le départ" })
  cancelBed(@Param("id") id: string, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.cancelBed(id, r));
  }

  @Post("victims/:id/move")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:view")
  @ApiOperation({
    summary: "Faire avancer une victime : départ, arrivée, retour, admission sur place, sortie",
    description: "Le départ demande un lit réservé (409 sinon). L'arrivée se confirme aussi par l'établissement qui l'attend ; les autres gestes reviennent à ceux qui tiennent la victime.",
  })
  move(@Param("id") id: string, @Body() dto: MoveDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.move(id, dto.move, r));
  }

  @Post("victims/:id/morgue")
  @HttpCode(200)
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:view")
  @ApiOperation({
    summary: "Confier un mort à une morgue : décès constaté à un point de tri, ou survenu dans l'établissement qui soigne la victime",
    description:
      "Ceux qui tiennent la victime, et le responsable de l'établissement où elle est admise. Le dossier s'ouvre à la morgue, réception à confirmer, et son responsable est prévenu ; le décès compte dans le bilan de l'opération, avec les pertes militaires si la fiche le dit ; le lit se libère. 409 en route, ou sans décès constaté sur le terrain.",
  })
  entrust(@Param("id") id: string, @Body() dto: EntrustBodyDto, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.entrust(id, dto, r));
  }

  @Delete("victims/:id")
  @ApiReturns("TriageBoardView")
  @RequirePermission("triage:delete")
  @ApiOperation({ summary: "Retirer une fiche (saisie en double) — Super Administrateur seulement" })
  removeVictim(@Param("id") id: string, @CurrentUser() user: AuthUser): TriageBoardView {
    return this.play(user, (r) => this.triage.removeVictim(id, r));
  }
}
