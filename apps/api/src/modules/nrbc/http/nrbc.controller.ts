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
import { NRBC_SPILLS, PLUME_MODELS, PLUME_WIND_MAX_KMH, type NrbcSpill, type PlumeModelId, type PlumeResult, type PlumeView, type SubstanceList } from "@/modules/nrbc/nrbc.types";

// ============================================================================
// ARGOS — adaptateur HTTP de la capacité NRBC
//
// Traduit HTTP ↔ cas d'usage, et le panache en FeatureCollection GeoJSON —
// le format que la source MapLibre du frontend consomme telle quelle. Le RBAC
// est appliqué ici, côté serveur (default-deny).
// ============================================================================

/** Les référentiels demandés ; ce qui n'en est pas un est ignoré, et rien demande les deux. */
function modelsOf(csv: string | undefined): PlumeModelId[] {
  return (csv ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter((m): m is PlumeModelId => (PLUME_MODELS as readonly string[]).includes(m));
}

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

  @Get("incidents/:incidentId/substance")
  @ApiReturns("Substance")
  @RequirePermission("incidents:view")
  @ApiOperation({
    summary: "Fiche de la substance identifiée sur un incident NRBC.",
    description:
      "À qui lit l'incident, sans ouvrir le référentiel ni le simulateur : l'hôpital qui reçoit les blessés et " +
      "l'unité engagée lisent l'isolement, la protection et les premiers soins de ce qui s'est répandu (ADR 0098).",
  })
  @ApiResponse({ status: 404, description: "Incident inconnu ou hors périmètre, ou aucune substance identifiée." })
  async incidentSubstance(@Param("incidentId") incidentId: string, @CurrentUser() user: AuthUser) {
    this.assertReach(incidentId, user);
    return this.nrbc.substanceOf(incidentId);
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
    const hour = hourRaw === undefined ? 0 : Number(hourRaw);
    if (!Number.isInteger(hour) || hour < 0 || hour > PLUME_MAX_HOUR) {
      throw new BadRequestException(`L'échéance doit être un entier entre 0 et ${PLUME_MAX_HOUR}.`);
    }
    return this.viewOf(await this.nrbc.plume(incidentId, modelsOf(modelsCsv), hour));
  }

  @Get("plume")
  @ApiReturns("PlumeView")
  @RequirePermission("nrbc:view")
  @ApiOperation({
    summary: "Panache chimique d'une hypothèse : un point, une substance, une ampleur, un vent (GeoJSON).",
    description:
      "Les mêmes gabarits ATP-45 et ERG 2024 que pour un incident, tracés pour un rejet qu'on suppose : " +
      "c'est ce que joue une fiche du registre des scénarios (ADR 0105). Rien n'est lu d'une prévision : " +
      "le vent est celui qu'on donne, et `wind.time` est nul. Le calcul ne garde rien.",
  })
  @ApiQuery({ name: "ll", description: "Point du rejet : longitude et latitude, séparées par une virgule." })
  @ApiQuery({ name: "windKmh", description: `Vitesse du vent à 10 m, de 0 à ${PLUME_WIND_MAX_KMH} km/h.` })
  @ApiQuery({ name: "windFromDeg", description: "Direction d'où vient le vent, de 0 à 359 degrés depuis le nord." })
  @ApiQuery({ name: "spill", required: false, enum: NRBC_SPILLS, description: "Ampleur du déversement. Défaut : grand, l'hypothèse prudente." })
  @ApiQuery({ name: "night", required: false, description: "« true » : de nuit, l'ERG porte plus loin. Défaut : de jour." })
  @ApiQuery({ name: "substanceId", required: false, description: "Fiche du catalogue. Sans elle, seul le gabarit ATP-45 se trace." })
  @ApiQuery({ name: "models", required: false, description: "Référentiels, séparés par des virgules (atp45,erg). Défaut : les deux." })
  @ApiResponse({ status: 400, description: "Point, vent ou ampleur hors de ce qui se calcule, ou substance inconnue." })
  async plumeFor(
    @Query("ll") llRaw?: string,
    @Query("windKmh") windRaw?: string,
    @Query("windFromDeg") fromRaw?: string,
    @Query("spill") spillRaw?: string,
    @Query("night") nightRaw?: string,
    @Query("substanceId") substanceId?: string,
    @Query("models") modelsCsv?: string,
  ): Promise<PlumeView> {
    const [lon, lat] = (llRaw ?? "").split(",").map((v) => (v.trim() === "" ? Number.NaN : Number(v)));
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 85) {
      throw new BadRequestException("Le rejet a besoin d'un point sur la carte.");
    }
    const windKmh = windRaw === undefined || windRaw.trim() === "" ? Number.NaN : Number(windRaw);
    if (!Number.isFinite(windKmh) || windKmh < 0 || windKmh > PLUME_WIND_MAX_KMH) {
      throw new BadRequestException(`La vitesse du vent va de 0 à ${PLUME_WIND_MAX_KMH} km/h.`);
    }
    const windFromDeg = fromRaw === undefined || fromRaw.trim() === "" ? Number.NaN : Number(fromRaw);
    if (!Number.isFinite(windFromDeg) || windFromDeg < 0 || windFromDeg >= 360) {
      throw new BadRequestException("La direction du vent va de 0 à 359 degrés.");
    }
    if (spillRaw !== undefined && !(NRBC_SPILLS as readonly string[]).includes(spillRaw)) {
      throw new BadRequestException("Ampleur du déversement inconnue.");
    }
    const result = await this.nrbc.hypothesis(
      {
        ll: [lon, lat],
        windKmh,
        windFromDeg,
        // Planification prudente : sans ampleur donnée, le grand déversement.
        spill: (spillRaw as NrbcSpill | undefined) ?? "large",
        night: nightRaw === "true",
        ...(substanceId?.trim() ? { substanceId: substanceId.trim() } : {}),
      },
      modelsOf(modelsCsv),
    );
    return this.viewOf(result);
  }

  /** Le calcul, ses zones rendues en FeatureCollection : le contrat de la source MapLibre `nrbc-plume`. */
  private viewOf(result: PlumeResult): PlumeView {
    return {
      incidentId: result.incidentId,
      substance: result.substance,
      spill: result.spill,
      hour: result.hour,
      wind: result.wind,
      models: result.models,
      generatedAt: result.generatedAt,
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
