import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { TRACING_KINDS, TRACING_LIMITS, TRACING_RULES, type LngLat, type TracingKind, type TracingRule } from "@/modules/tracings/domain/tracings";

const PAIRS = { type: "array", items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } } as const;

export class NewTracingDto {
  @ApiProperty({ example: "INC-2616" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;

  @ApiProperty({ enum: TRACING_KINDS, description: "Périmètre, barrage ou itinéraire" })
  @IsIn(TRACING_KINDS)
  kind!: TracingKind;

  @ApiProperty({
    enum: TRACING_RULES,
    description: "La consigne. Périmètre : `forbidden`, `rescue`, `evacuate`. Barrage : `closed`, `rescue`. Itinéraire : `rescue`, `evacuation`, `detour`.",
  })
  @IsIn(TRACING_RULES)
  rule!: TracingRule;

  @ApiProperty({ maxLength: TRACING_LIMITS.name, example: "Barrage de Ouirgane" })
  @IsString() @MinLength(1) @MaxLength(TRACING_LIMITS.name)
  name!: string;

  @ApiProperty({ ...PAIRS, description: "Longitude et latitude : le contour, le centre d'un cercle, le barrage, ou les points de passage", example: [[-8.0823, 31.1701]] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(TRACING_LIMITS.outline + 1) @IsArray({ each: true })
  points!: LngLat[];

  @ApiPropertyOptional({ minimum: TRACING_LIMITS.radiusMin, maximum: TRACING_LIMITS.radiusMax, description: "Le rayon d'un périmètre tracé en cercle, en mètres" })
  @IsOptional() @IsInt() @Min(TRACING_LIMITS.radiusMin) @Max(TRACING_LIMITS.radiusMax)
  radiusM?: number;

  @ApiPropertyOptional({ ...PAIRS, description: "La route suivie entre les points de passage, quand elle est connue" })
  @IsOptional() @IsArray() @ArrayMaxSize(TRACING_LIMITS.line) @IsArray({ each: true })
  line?: LngLat[];

  @ApiPropertyOptional({ description: "L'unité engagée sur l'opération qui tient le barrage ou le périmètre ; vide, personne", example: "U3" })
  @IsOptional() @IsString() @MaxLength(40)
  unitId?: string;

  @ApiPropertyOptional({ maxLength: TRACING_LIMITS.note })
  @IsOptional() @IsString() @MaxLength(TRACING_LIMITS.note)
  note?: string;

  @ApiPropertyOptional({ description: "Il est déjà en place sur le terrain" })
  @IsOptional() @IsBoolean()
  active?: boolean;
}

/** Ce qui se change après coup : ni l'opération, ni la sorte. */
export class EditTracingDto extends PartialType(PickType(NewTracingDto, ["rule", "name", "points", "radiusM", "line", "unitId", "note"] as const)) {}

export class LiftTracingDto {
  @ApiPropertyOptional({ maxLength: TRACING_LIMITS.note, description: "Pourquoi il est levé" })
  @IsOptional() @IsString() @MaxLength(TRACING_LIMITS.note)
  note?: string;
}
