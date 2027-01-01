import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { SKETCH_AUDIENCES, SKETCH_COLORS, SKETCH_KINDS, SKETCH_LIMITS, type LngLat, type SketchAudience, type SketchColor, type SketchKind } from "@/modules/sketches/domain/sketches";

const PAIRS = { type: "array", items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } } as const;

export class NewSketchDto {
  @ApiProperty({ enum: SKETCH_KINDS, description: "Point, trait, flèche, zone, cercle ou texte" })
  @IsIn(SKETCH_KINDS)
  kind!: SketchKind;

  @ApiPropertyOptional({ maxLength: SKETCH_LIMITS.label, description: "Le nom écrit à côté ; obligatoire pour un texte", example: "Effort principal" })
  @IsOptional() @IsString() @MaxLength(SKETCH_LIMITS.label)
  label?: string;

  @ApiPropertyOptional({ maxLength: SKETCH_LIMITS.note })
  @IsOptional() @IsString() @MaxLength(SKETCH_LIMITS.note)
  note?: string;

  @ApiProperty({ enum: SKETCH_COLORS })
  @IsIn(SKETCH_COLORS)
  color!: SketchColor;

  @ApiProperty({ ...PAIRS, description: "Longitude et latitude : le point, le centre du cercle, le trait ou le contour", example: [[-8.0823, 31.1701]] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(SKETCH_LIMITS.points + 1) @IsArray({ each: true })
  points!: LngLat[];

  @ApiPropertyOptional({ minimum: SKETCH_LIMITS.radiusMin, maximum: SKETCH_LIMITS.radiusMax, description: "Le rayon d'un cercle, en mètres" })
  @IsOptional() @IsInt() @Min(SKETCH_LIMITS.radiusMin) @Max(SKETCH_LIMITS.radiusMax)
  radiusM?: number;

  @ApiPropertyOptional({ description: "L'opération qu'il concerne ; vide, aucune", example: "INC-2616" })
  @IsOptional() @IsString() @MaxLength(40)
  incidentId?: string;

  @ApiProperty({ enum: SKETCH_AUDIENCES, description: "Qui le lit : `me` son auteur, `side` son côté, `all` tous ceux qui voient la carte" })
  @IsIn(SKETCH_AUDIENCES)
  audience!: SketchAudience;
}

/** Tout se change après coup, sauf la sorte. */
export class EditSketchDto extends PartialType(OmitType(NewSketchDto, ["kind"] as const)) {}
