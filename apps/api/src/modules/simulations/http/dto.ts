// ============================================================================
// IRIS — DTO HTTP du registre des scénarios (forme et bornes ; les règles
// fines — paramètres exigés par l'aléa, cycle de vie — sont au domaine)
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import {
  FAULT_MECHANISMS,
  FIGURE_UNITS,
  FLOOD_SOURCES,
  FUEL_KINDS,
  SCENARIO_HAZARDS,
  SCENARIO_LIMITS,
  SCENARIO_MODELS,
  SCENARIO_STATUSES,
  SPILL_KINDS,
  TSUNAMI_FAULTS,
  type FaultMechanism,
  type FigureUnit,
  type FloodSource,
  type FuelKind,
  type ScenarioHazard,
  type ScenarioModel,
  type ScenarioStatus,
  type SpillKind,
  type TsunamiFault,
} from "@/modules/simulations/domain/scenarios";

export class ScenarioPlaceDto {
  @ApiPropertyOptional({ maxLength: SCENARIO_LIMITS.placeChars, description: "Ce qu'on en dit en clair (« Barrage Lalla Takerkoust »)." })
  @IsOptional()
  @IsString()
  @MaxLength(SCENARIO_LIMITS.placeChars * 2)
  label?: string;

  @ApiPropertyOptional({ description: "Province ; déduite du point si elle est absente." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  province?: string;

  @ApiPropertyOptional({ description: "Région ; déduite de la province si elle est absente." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  region?: string;

  @ApiProperty({ type: [Number], description: "Le point du scénario, [longitude, latitude]." })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({}, { each: true })
  ll!: [number, number];
}

/** Le bilan POSÉ par l'auteur : ce que le scénario demande à la station. */
export class ScenarioTollDto {
  @ApiProperty({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Blessés, urgences absolues comprises." })
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  injured!: number;

  @ApiProperty({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Urgences absolues (triage rouge), comprises dans les blessés." })
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  urgent!: number;

  @ApiProperty({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Morts." })
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  dead!: number;

  @ApiProperty({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Personnes à héberger." })
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  sheltered!: number;

  @ApiProperty({ minimum: 0, maximum: 500, description: "Unités à engager, telles que l'auteur les estime." })
  @IsInt()
  @Min(0)
  @Max(500)
  units!: number;
}

/** Une épreuve des moyens posée hors de toute fiche : une région, et ce qui s'y ajouterait. */
export class TrialQuery {
  @ApiProperty({ description: "Nom exact de la région (« Marrakech-Safi »).", maxLength: 60 })
  @IsString()
  @MaxLength(60)
  region!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Blessés à hospitaliser, urgences absolues comprises. Défaut : 0." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  injured?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Urgences absolues, comprises dans les blessés. Défaut : 0." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  urgent?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Morts. Défaut : 0." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  dead?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: SCENARIO_LIMITS.toll, description: "Personnes à héberger. Défaut : 0." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(SCENARIO_LIMITS.toll)
  sheltered?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 500, description: "Unités à engager. Défaut : 0." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500)
  units?: number;
}

/** Les paramètres du modèle, à plat : chaque aléa exige les siens. */
export class ScenarioParamsDto {
  @ApiPropertyOptional({ minimum: 3, maximum: 9, description: "Magnitude. Séisme : de 5 à 7,9, ce que son équation sait dire. Tsunami (séisme libre) : de 6 à 9." })
  @IsOptional()
  @IsNumber()
  magnitude?: number;

  @ApiPropertyOptional({ minimum: 5, maximum: 200, description: "Séisme : profondeur du foyer (km)." })
  @IsOptional()
  @IsNumber()
  depthKm?: number;

  @ApiPropertyOptional({ description: "Séisme : de nuit (les gens sont chez eux). Panache : de nuit (l'air est stable, le nuage porte plus loin)." })
  @IsOptional()
  @IsBoolean()
  night?: boolean;

  @ApiPropertyOptional({ description: "Panache : fiche de la bibliothèque des substances." })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  substanceId?: string;

  @ApiPropertyOptional({ description: "Panache : nom de la substance, tel qu'il s'affiche." })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  substanceName?: string;

  @ApiPropertyOptional({ enum: SPILL_KINDS, description: "Panache : ampleur du déversement, au sens de l'ERG (petit : un fût, une bouteille ; grand : une citerne, plusieurs colis)." })
  @IsOptional()
  @IsIn(SPILL_KINDS)
  spill?: SpillKind;

  @ApiPropertyOptional({ minimum: 0, maximum: 200, description: "Panache, feu : vitesse du vent (km/h)." })
  @IsOptional()
  @IsNumber()
  windKmh?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 359, description: "Panache, feu : direction d'OÙ vient le vent (degrés, 0 = nord)." })
  @IsOptional()
  @IsNumber()
  windFromDeg?: number;

  @ApiPropertyOptional({ enum: FUEL_KINDS, description: "Feu : combustible dominant, un des lits normalisés." })
  @IsOptional()
  @IsIn(FUEL_KINDS)
  fuel?: FuelKind;

  @ApiPropertyOptional({ minimum: -20, maximum: 55, description: "Feu : température de l'air (°C)." })
  @IsOptional()
  @IsNumber()
  tempC?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100, description: "Feu : humidité relative (%)." })
  @IsOptional()
  @IsNumber()
  humidityPct?: number;

  @ApiPropertyOptional({ minimum: 30, maximum: 300, description: "Feu : eau dans la végétation vivante (% de la masse sèche)." })
  @IsOptional()
  @IsNumber()
  livePct?: number;

  @ApiPropertyOptional({ enum: FLOOD_SOURCES, description: "Crue : d'où vient l'eau." })
  @IsOptional()
  @IsIn(FLOOD_SOURCES)
  source?: FloodSource;

  @ApiPropertyOptional({ minimum: 1, maximum: 20_000, description: "Crue de rivière : débit de pointe (m³/s)." })
  @IsOptional()
  @IsNumber()
  flow?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 72, description: "Crue de rivière, déversement : durée de l'apport (heures)." })
  @IsOptional()
  @IsNumber()
  durationH?: number;

  @ApiPropertyOptional({ minimum: 0.1, maximum: 5_000, description: "Déversement, rupture de barrage : volume relâché (hm³, millions de m³)." })
  @IsOptional()
  @IsNumber()
  volumeHm3?: number;

  @ApiPropertyOptional({ minimum: 5, maximum: 250, description: "Rupture de barrage : hauteur d'eau derrière l'ouvrage (m)." })
  @IsOptional()
  @IsNumber()
  damHeightM?: number;

  @ApiPropertyOptional({ enum: TSUNAMI_FAULTS, description: "Tsunami : la faille qui rompt ; `custom` pour un séisme libre." })
  @IsOptional()
  @IsIn(TSUNAMI_FAULTS)
  fault?: TsunamiFault;

  @ApiPropertyOptional({ enum: FAULT_MECHANISMS, description: "Tsunami, séisme libre : comment la faille a joué." })
  @IsOptional()
  @IsIn(FAULT_MECHANISMS)
  mechanism?: FaultMechanism;

  @ApiPropertyOptional({ minimum: 0, maximum: 359, description: "Tsunami, séisme libre : azimut de la faille (degrés, 0 = nord)." })
  @IsOptional()
  @IsNumber()
  strikeDeg?: number;

  @ApiPropertyOptional({ minimum: 5, maximum: 90, description: "Tsunami, séisme libre : pendage du plan de faille (degrés)." })
  @IsOptional()
  @IsNumber()
  dipDeg?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 50, description: "Tsunami, séisme libre : profondeur du haut de la faille sous le fond (km)." })
  @IsOptional()
  @IsNumber()
  topKm?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180, description: "Tsunami, séisme libre : longitude de l'épicentre." })
  @IsOptional()
  @IsNumber()
  srcLng?: number;

  @ApiPropertyOptional({ minimum: -90, maximum: 90, description: "Tsunami, séisme libre : latitude de l'épicentre." })
  @IsOptional()
  @IsNumber()
  srcLat?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: SCENARIO_LIMITS.horizonH, description: "Feu, crue, tsunami : durée jouée (heures)." })
  @IsOptional()
  @IsNumber()
  horizonH?: number;
}

export class ScenarioContentDto {
  @ApiProperty({ maxLength: SCENARIO_LIMITS.nameChars, description: "Nom du scénario (« Séisme d'Al Haouz rejoué »)." })
  @IsString()
  @MaxLength(SCENARIO_LIMITS.nameChars * 2)
  name!: string;

  @ApiProperty({ enum: SCENARIO_HAZARDS, description: "L'aléa joué." })
  @IsIn(SCENARIO_HAZARDS)
  hazard!: ScenarioHazard;

  @ApiProperty({ type: ScenarioPlaceDto })
  @ValidateNested()
  @Type(() => ScenarioPlaceDto)
  place!: ScenarioPlaceDto;

  @ApiProperty({ type: ScenarioParamsDto })
  @ValidateNested()
  @Type(() => ScenarioParamsDto)
  params!: ScenarioParamsDto;

  @ApiProperty({ type: ScenarioTollDto })
  @ValidateNested()
  @Type(() => ScenarioTollDto)
  toll!: ScenarioTollDto;

  @ApiPropertyOptional({ maxLength: SCENARIO_LIMITS.noteChars, description: "L'intention du scénario, sa source, l'exercice visé." })
  @IsOptional()
  @IsString()
  @MaxLength(SCENARIO_LIMITS.noteChars * 2)
  note?: string;
}

export class ScenarioFigureDto {
  @ApiProperty({ maxLength: 40, description: "Clé du chiffre ; l'écran l'écrit dans sa langue." })
  @IsString()
  @MaxLength(40)
  key!: string;

  @ApiProperty()
  @IsNumber()
  value!: number;

  @ApiProperty({ enum: FIGURE_UNITS, description: "Unité ; l'écran l'écrit dans sa langue. `ems` : intensité EMS-98 ; `hm3` : millions de m³ ; `m3s` : m³/s ; vide : sans unité." })
  @IsIn(FIGURE_UNITS)
  unit!: FigureUnit;
}

export class ScenarioReachDto {
  @ApiProperty({ enum: ["hospital", "unit", "shelter", "city", "province"] })
  @IsIn(["hospital", "unit", "shelter", "city", "province"])
  kind!: "hospital" | "unit" | "shelter" | "city" | "province";

  @ApiProperty({ maxLength: 60 })
  @IsString()
  @MaxLength(60)
  id!: string;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, description: "Minutes après le départ ; absent quand le modèle ne date pas son effet." })
  @IsOptional()
  @IsNumber()
  minutes?: number | null;

  @ApiPropertyOptional({ description: "La valeur atteinte alors (lame d'eau, intensité, distance)." })
  @IsOptional()
  @IsNumber()
  value?: number;

  @ApiPropertyOptional({ enum: FIGURE_UNITS })
  @IsOptional()
  @IsIn(FIGURE_UNITS)
  unit?: FigureUnit;
}

export class ScenarioZoneDto {
  @ApiProperty({ maxLength: 24, description: "« danger », « protection », « vigilance », « flooded », « burnt »." })
  @IsString()
  @MaxLength(24)
  key!: string;

  @ApiProperty({ description: "Anneau fermé de points [longitude, latitude].", isArray: true, items: { type: "array", items: { type: "number" } } })
  @IsArray()
  @ArrayMaxSize(SCENARIO_LIMITS.ringPoints)
  ring!: [number, number][];

  @ApiPropertyOptional({ description: "Surface du contour (km²)." })
  @IsOptional()
  @IsNumber()
  km2?: number;
}

export class ScenarioResultDto {
  @ApiProperty({ enum: SCENARIO_MODELS, description: "Le modèle qui produit ces chiffres." })
  @IsIn(SCENARIO_MODELS)
  model!: ScenarioModel;

  @ApiProperty({ type: [ScenarioFigureDto] })
  @IsArray()
  @ArrayMaxSize(SCENARIO_LIMITS.figures)
  @ValidateNested({ each: true })
  @Type(() => ScenarioFigureDto)
  figures!: ScenarioFigureDto[];

  @ApiProperty({ type: [ScenarioReachDto] })
  @IsArray()
  @ArrayMaxSize(SCENARIO_LIMITS.reached)
  @ValidateNested({ each: true })
  @Type(() => ScenarioReachDto)
  reached!: ScenarioReachDto[];

  @ApiProperty({ type: [ScenarioZoneDto] })
  @IsArray()
  @ArrayMaxSize(SCENARIO_LIMITS.zones)
  @ValidateNested({ each: true })
  @Type(() => ScenarioZoneDto)
  zones!: ScenarioZoneDto[];

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, description: "Population exposée, quand le modèle sait la dire." })
  @IsOptional()
  @IsNumber()
  exposed?: number | null;
}

export class ScenarioLessonDto {
  @ApiProperty({ maxLength: SCENARIO_LIMITS.lessonChars, description: "Ce que le scénario apprend, et ce qu'il faut en faire." })
  @IsString()
  @MaxLength(SCENARIO_LIMITS.lessonChars * 2)
  text!: string;
}

export class ScenarioLinkDto {
  @ApiProperty({ enum: ["plan", "exercise"], description: "Ce que la leçon a fait écrire." })
  @IsIn(["plan", "exercise"])
  kind!: "plan" | "exercise";

  @ApiProperty({ maxLength: 40 })
  @IsString()
  @MaxLength(40)
  id!: string;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MaxLength(80)
  label!: string;
}

export class ScenarioStatusDto {
  @ApiProperty({ enum: SCENARIO_STATUSES, description: "« archived » pour archiver ; l'état d'avant pour rouvrir. Les autres se prennent par le geste qui les produit." })
  @IsIn(SCENARIO_STATUSES)
  status!: ScenarioStatus;
}
