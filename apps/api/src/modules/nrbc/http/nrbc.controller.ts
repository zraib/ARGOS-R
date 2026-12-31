import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import { NrbcDto } from "@/modules/domain/dto";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { NrbcService, PLUME_MAX_HOUR } from "@/modules/nrbc/nrbc.service";
import { PLUME_MODELS, type PlumeModelId, type PlumeView, type SubstanceList } from "@/modules/nrbc/nrbc.types";

// ============================================================================
// ARGOS — adaptateur HTTP de la capacité NRBC
//
// Traduit HTTP ↔ cas d'usage, et le panache en FeatureCollection GeoJSON —
// le format que la source MapLibre du frontend consomme telle quelle. Le RBAC
// est appliqué ici, côté serveur (default-deny).
// ============================================================================

@ApiTags("nrbc")
@ApiBearerAuth()
@Controller("nrbc")
export class NrbcController {
  constructor(
    private readonly nrbc: NrbcService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
  ) {}

  /** Hors de sa portée, une opération n'existe pas (404), panache compris. */
  private assertReach(incidentId: string, user: AuthUser): void {
    if (!incidentReach(user, this.domain, this.visibility)(incidentId)) throw new NotFoundException(`Incident inconnu : ${incidentId}`);
  }

  @Get("substances")
  @ApiReturns("SubstanceList")
  @RequirePermission("nrbc:view")
  @ApiOperation({
    summary: "Catalogue des substances chimiques (table 1 de l'ERG 2024).",
    description:
      "Distances d'isolement initial et d'action de protection par substance. `ergVerified` distingue " +
      "les valeurs relevées sur l'ERG 2024 de celles restant à confirmer — l'interface l'affiche.",
  })
  async substances(): Promise<SubstanceList> {
    return { substances: await this.nrbc.substances() };
  }

  @Get("library")
  @ApiReturns("SubstanceLibrary")
  @RequirePermission("nrbc:view")
  @ApiOperation({
    summary: "Bibliothèque de substances dangereuses — recherche et provenance (lot N-3).",
    description:
      "Recherche libre sur le nom, les SYNONYMES, le numéro ONU et le numéro CAS : sur intervention, " +
      "ce qui est lu sur l'étiquette orange d'une citerne est un numéro, pas un nom. " +
      "La réponse porte l'état de provenance de TOUTE la bibliothèque — combien de fiches ont été " +
      "confrontées à CAMEO Chemicals, combien de jeux de distances relevés sur l'ERG 2024. " +
      "ARGOS n'interroge aucun service tiers à l'exécution (ADR 0006).",
  })
  @ApiQuery({ name: "q", required: false, description: "Nom, synonyme, n° ONU ou n° CAS. Vide = toute la bibliothèque." })
  @ApiQuery({
    name: "letter",
    required: false,
    description: "Feuilletage alphabétique : une lettre A–Z, ou « # » pour tout ce qui ne commence pas par une lettre latine. Se cumule avec `q`.",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    description: "Plafond de résultats rendus (défaut 200, maximum 1000). `matched` porte le compte réel avant plafond.",
  })
  @ApiQuery({
    name: "lang",
    required: false,
    description: "Langue de classement et d'indexation alphabétique (fr par défaut).",
    enum: ["fr", "en", "ar"],
  })
  async library(
    @Query("q") q?: string,
    @Query("letter") letter?: string,
    @Query("limit") limit?: string,
    @Query("lang") lang?: string,
  ) {
    // La lettre est normalisée ici plutôt qu'au filtre : « a » et « A » sont le
    // même rayon, et une valeur fantaisiste doit être ignorée, pas vider la liste.
    const l = letter?.trim().toUpperCase();
    const n = Number.parseInt(limit ?? "", 10);
    return this.nrbc.library(q, {
      letter: l && (l === "#" || /^[A-Z]$/.test(l)) ? l : undefined,
      limit: Number.isFinite(n) ? n : undefined,
      lang: lang === "en" || lang === "ar" ? lang : "fr",
    });
  }

  @Get("substances/:id")
  @ApiReturns("Substance")
  @RequirePermission("nrbc:view")
  @ApiOperation({
    summary: "Fiche opérationnelle d'une substance.",
    description:
      "Aspect, densité de vapeur, comportement du nuage, effets, réactivité et protection. " +
      "`sheetVerified` porte sur la FICHE, `ergVerified` sur les DISTANCES : ce sont deux sources " +
      "distinctes, et une fiche juste n'implique pas des distances justes.",
  })
  @ApiResponse({ status: 404, description: "Substance inconnue." })
  async substance(@Param("id") id: string) {
    const s = await this.nrbc.substance(id);
    if (!s) throw new NotFoundException(`Substance inconnue : ${id}`);
    return s;
  }

  @Patch("incidents/:incidentId")
  @ApiReturns("Incident")
  @RequirePermission("nrbc:update")
  @ApiOperation({
    summary: "Identifier la nature du danger NRBC d'un incident, ou la corriger.",
    description:
      "Remplace le volet NRBC de la fiche. Les distances et le panache en dépendent : le PC tactique, le PC FAR, " +
      "le PC opérationnel et les responsables engagés en sont alertés.",
  })
  @ApiResponse({ status: 400, description: "Substance absente du catalogue." })
  @ApiResponse({ status: 404, description: "Incident inconnu ou hors périmètre." })
  @ApiResponse({ status: 409, description: "L'incident n'est pas NRBC, ou il est clos." })
  async identify(@Param("incidentId") incidentId: string, @Body() dto: NrbcDto, @CurrentUser() user: AuthUser) {
    this.assertReach(incidentId, user);
    return this.means.incident(await this.nrbc.identify(incidentId, dto, user.username), this.means.readerOf(user));
  }

  @Get("plume/:incidentId")
  @ApiReturns("PlumeView")
  @RequirePermission("nrbc:view")
  @ApiOperation({
    summary: "Panache chimique estimé d'un incident NRBC (GeoJSON).",
    description:
      "Gabarits ATP-45 et/ou ERG 2024 orientés par la PRÉVISION de vent au point du rejet, à l'échéance " +
      "H+0 … H+6. C'est une estimation de planification, pas une mesure : la réponse transporte l'heure " +
      "du pas de vent utilisé, et les zones directionnelles sont omises quand la prévision est indisponible.",
  })
  @ApiQuery({ name: "models", required: false, description: "Référentiels, séparés par des virgules (atp45,erg). Défaut : les deux." })
  @ApiQuery({ name: "hour", required: false, description: `Échéance 0–${PLUME_MAX_HOUR} (H+n). Défaut : 0.` })
  async plume(
    @Param("incidentId") incidentId: string,
    @CurrentUser() user: AuthUser,
    @Query("models") modelsCsv?: string,
    @Query("hour") hourRaw?: string,
  ): Promise<PlumeView> {
    this.assertReach(incidentId, user);
    const models = (modelsCsv ?? "")
      .split(",")
      .map((m) => m.trim())
      .filter((m): m is PlumeModelId => (PLUME_MODELS as readonly string[]).includes(m));
    const hour = hourRaw === undefined ? 0 : Number(hourRaw);
    if (!Number.isInteger(hour) || hour < 0 || hour > PLUME_MAX_HOUR) {
      throw new BadRequestException(`L'échéance doit être un entier entre 0 et ${PLUME_MAX_HOUR}.`);
    }
    const result = await this.nrbc.plume(incidentId, models, hour);
    return {
      incidentId: result.incidentId,
      substance: result.substance,
      spill: result.spill,
      hour: result.hour,
      wind: result.wind,
      models: result.models,
      generatedAt: result.generatedAt,
      // La FeatureCollection est le contrat de la source MapLibre `nrbc-plume`.
      fc: {
        type: "FeatureCollection" as const,
        features: result.zones.map((z) => ({
          type: "Feature" as const,
          properties: {
            model: z.model,
            level: z.level,
            kind: z.kind,
            radiusKm: z.radiusKm ?? null,
            reachKm: z.reachKm ?? null,
            // Nappe d'AXE sous le seuil de vent : la carte la trace en tireté,
            // pour qu'elle ne se lise pas comme un périmètre à poser.
            lowWind: z.lowWind ?? false,
          },
          geometry: { type: "Polygon" as const, coordinates: [z.ring] },
        })),
      },
    };
  }
}
