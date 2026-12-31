import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { TrackingService, type TrackingActor } from "@/modules/tracking/tracking.service";
import { DeclareTrackerDto, SharePositionDto, UpdateTrackerDto } from "@/modules/tracking/http/tracking.dto";
import { SelfService } from "@/common/decorators/self-service.decorator";
import type { MyTracker, Tracker, TrackerView } from "@/modules/tracking/tracking.types";
import { responsibilityOfRole } from "@/shared/responsibilities";
import { assignableSides } from "@/shared/sides";

// ============================================================================
// ARGOS — adaptateur HTTP du suivi de traceurs FMC920 (lot N-2)
//
// Traduit HTTP ↔ cas d'usage, rien d'autre. Le RBAC est appliqué ICI, côté
// serveur (default-deny) : le masquage côté navigateur n'est pas un contrôle de
// sécurité. La suppression définitive exige `tracking:delete`, que la matrice
// n'accorde à personne — donc au seul superadmin (joker `*`).
//
// L'INGESTION DES BOÎTIERS N'A PAS D'ENTRÉE HTTP, et c'est délibéré : leurs
// positions n'entrent que par l'écouteur TCP, où l'IMEI est confronté au
// registre. Une route qui accepterait une position sur simple jeton
// permettrait à n'importe quel compte de faire mentir la carte sur la
// position d'une unité. La seule entrée HTTP est le PARTAGE PAR L'APPLICATION
// (ADR 0008, révision) : un compte ne verse que sur SON partage, déclaré au
// registre — il ne peut dire que sa propre position.
//
// QUI LIT QUOI (ADR 0067) : un militaire lit tous les traceurs, un civil ceux
// des moyens civils, jamais la position d'un moyen militaire, même partagé ; un
// responsable lit ceux de l'entité qu'il tient.
// ============================================================================

@ApiTags("tracking")
@ApiBearerAuth()
@Controller("tracking")
export class TrackingController {
  constructor(
    private readonly tracking: TrackingService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  @Get("trackers")
  @ApiReturns("TrackerView", { array: true })
  @RequirePermission("tracking:view")
  @ApiOperation({
    summary: "Traceurs déclarés, avec leur dernière position connue.",
    description:
      "`last` est la dernière position EXPLOITABLE ; `lastSeenAt` le dernier contact, fix ou non. " +
      "Les deux sont distincts à dessein : un boîtier peut émettre fidèlement depuis un sous-sol " +
      "sans jamais se localiser, et le confondre avec un boîtier muet enverrait chercher une panne " +
      "qui n'existe pas.",
  })
  @ApiQuery({ name: "includeArchived", required: false, type: Boolean })
  async list(@CurrentUser() user: AuthUser, @Query("includeArchived") includeArchived?: string): Promise<TrackerView[]> {
    const view = this.viewer(user);
    return (await this.tracking.list(includeArchived === "true")).filter((t) => this.reads(user, t)).map(view);
  }

  @Get("trackers/mine")
  @ApiReturns("MyTracker")
  @SelfService()
  @ApiOperation({ summary: "Le partage de position de MON compte (null si aucun n'est déclaré)." })
  async mine(@CurrentUser() user: AuthUser): Promise<MyTracker> {
    const mine = await this.tracking.mine(user.username);
    return { tracker: mine && this.viewer(user)(mine) };
  }

  @Post("trackers/mine")
  @ApiReturns("TrackerView", { status: 201 })
  @SelfService()
  @ApiOperation({
    summary: "Ouvrir le partage de MA position, ou retrouver celui qui existe.",
    description: "Dire où l'on est ne demande la permission de personne. Le chef d'une unité dit où elle est : son partage l'équipe d'office.",
  })
  @ApiResponse({ status: 409, description: "Partage retiré du service par ceux qui tiennent le registre." })
  async openMine(@CurrentUser() user: AuthUser): Promise<TrackerView> {
    return this.viewer(user)(await this.tracking.share(user.username));
  }

  @Delete("trackers/mine/position")
  @ApiReturns("MyTracker")
  @SelfService()
  @ApiOperation({ summary: "Arrêter de partager MA position : la dernière quitte la carte." })
  async stopMine(@CurrentUser() user: AuthUser): Promise<MyTracker> {
    await this.tracking.stopSharing(user.username);
    return this.mine(user);
  }

  @Post("trackers/:id/position")
  @ApiReturns("TrackerView", { status: 201 })
  @SelfService()
  @ApiOperation({ summary: "Verser la position de mon téléphone sur MON partage (application) — seul le compte du partage peut verser, et seulement sur un partage actif : un compte ne dit que sa propre position." })
  @ApiResponse({ status: 403, description: "Ce partage n'est pas celui du compte connecté." })
  @ApiResponse({ status: 409, description: "Boîtier (positions par le réseau seulement) ou partage archivé." })
  async share(@Param("id") id: string, @Body() dto: SharePositionDto, @CurrentUser() user: AuthUser): Promise<TrackerView> {
    return this.viewer(user)(await this.tracking.sharePosition(id, user.username, dto));
  }

  @Get("trackers/:id")
  @ApiReturns("TrackerView")
  @RequirePermission("tracking:view")
  @ApiOperation({ summary: "Un traceur et sa trace récente." })
  @ApiResponse({ status: 404, description: "Traceur inconnu." })
  async get(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<TrackerView> {
    return this.viewer(user)(await this.readable(id, user));
  }

  @Post("trackers")
  @ApiReturns("TrackerView", { status: 201 })
  @RequirePermission("tracking:create")
  @ApiOperation({
    summary: "Déclarer un traceur — sans quoi le boîtier n'est pas admis.",
    description:
      "Le registre EST la liste blanche de l'écouteur TCP. Déclarer un traceur n'est pas un " +
      "rangement : c'est l'acte qui autorise un boîtier à parler à ARGOS.",
  })
  @ApiResponse({ status: 400, description: "IMEI mal formé ou déjà déclaré ; compte partageant déjà sa position ; moyen absent des registres." })
  @ApiResponse({ status: 403, description: "Moyen de l'autre côté : chaque PC équipe les siens." })
  @ApiResponse({ status: 409, description: "Ce véhicule ou cette personne a déjà un traceur en service." })
  async declare(@Body() dto: DeclareTrackerDto, @CurrentUser() user: AuthUser): Promise<TrackerView> {
    this.assertIncident(user, dto.incidentId);
    const tracker = await this.tracking.declare({
      source: dto.source,
      imei: dto.imei,
      account: dto.account,
      label: dto.label,
      target: dto.target ?? null,
      incidentId: dto.incidentId ?? null,
      actor: actorOf(user),
    });
    return this.viewer(user)(tracker);
  }

  @Patch("trackers/:id")
  @ApiReturns("TrackerView")
  @RequirePermission("tracking:update")
  @ApiOperation({
    summary: "Modifier le libellé, le rattachement, l'engagement, ou archiver.",
    description:
      "Archiver retire le boîtier du service : il cesse d'être admis à la poignée de main et " +
      "sort des cartes, mais son historique reste lisible. C'est le geste attendu pour un boîtier " +
      "volé, réformé ou rendu.",
  })
  @ApiResponse({ status: 404, description: "Traceur inconnu." })
  @ApiResponse({ status: 403, description: "Moyen de l'autre côté : chaque PC équipe les siens." })
  @ApiResponse({ status: 409, description: "Ce véhicule ou cette personne a déjà un traceur en service." })
  async update(@Param("id") id: string, @Body() dto: UpdateTrackerDto, @CurrentUser() user: AuthUser): Promise<TrackerView> {
    const before = await this.readable(id, user);
    if (dto.incidentId !== before.incidentId) this.assertIncident(user, dto.incidentId);
    return this.viewer(user)(await this.tracking.update(id, dto, actorOf(user)));
  }

  @Delete("trackers/:id")
  @ApiReturns("Deleted")
  @RequirePermission("tracking:delete")
  @ApiOperation({
    summary: "Supprimer définitivement un traceur — SUPERADMIN uniquement.",
    description: "L'archivage reste le geste par défaut : il conserve la trace passée du moyen.",
  })
  @ApiResponse({ status: 403, description: "Réservé au Super Administrateur." })
  @ApiResponse({ status: 404, description: "Traceur inconnu." })
  async remove(@Param("id") id: string) {
    await this.tracking.remove(id);
    return { deleted: id };
  }

  // --- ce que ce compte lit ---------------------------------------------------

  private reads(user: AuthUser, tracker: Tracker): boolean {
    const kind = responsibilityOfRole(user.role);
    if (kind) {
      const thing = this.tracking.thingOf(tracker);
      return !!thing && thing.holderKind === (kind === "equipment" ? "unit" : kind) && thing.holderId === user.scope?.[kind];
    }
    return this.tracking.sideOf(tracker) === "civil" || !this.means.isCivil(user);
  }

  /** Un traceur que ce compte ne lit pas est introuvable, pas interdit. */
  private async readable(id: string, user: AuthUser): Promise<Tracker> {
    const tracker = await this.tracking.get(id);
    if (!this.reads(user, tracker)) throw new NotFoundException(`Traceur inconnu : ${id}`);
    return tracker;
  }

  private viewer(user: AuthUser): (tracker: Tracker) => TrackerView {
    const reach = incidentReach(user, this.domain, this.visibility);
    return ({ incidentId: said, ...tracker }) => {
      const thing = this.tracking.thingOf({ ...tracker, incidentId: said });
      const incidentId = said ?? thing?.incidentId ?? null;
      const hidden = !!incidentId && !reach(incidentId);
      return {
        ...tracker,
        side: thing?.side ?? tracker.side ?? "military",
        means: thing ? { label: thing.label, detail: thing.detail, holderKind: thing.holderKind, holderId: thing.holderId, holderName: thing.holderName } : null,
        incidentId: hidden ? null : incidentId,
        ...(hidden ? { incidentElsewhere: true } : {}),
        ...(!said && incidentId ? { incidentFollowed: true } : {}),
      };
    };
  }

  private assertIncident(user: AuthUser, incidentId: string | null | undefined): void {
    if (!incidentId) return;
    if (!incidentReach(user, this.domain, this.visibility)(incidentId)) throw new NotFoundException(`Incident introuvable : ${incidentId}`);
  }
}

const actorOf = (user: AuthUser): TrackingActor => ({ username: user.username, sides: assignableSides(user.role) });
