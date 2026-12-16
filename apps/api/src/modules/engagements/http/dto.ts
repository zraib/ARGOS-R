// ============================================================================
// IRIS — DTO HTTP du registre des engagements (validation de surface et documentation)
//
// Les règles fines (incident ouvert, ressource disponible, stock suffisant,
// lot entier ou rien) sont celles du domaine et du cas d'usage ; ici, la
// forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { ENGAGEMENT_KINDS, ENGAGEMENT_LIMITS, type EngagementKind } from "@/modules/engagements/domain/engagements";

export class AssignItemDto {
  @ApiProperty({ enum: ENGAGEMENT_KINDS, description: "Personne (`PE-n`), véhicule (`VH-n`) ou matériel d'un parc (`EQ-n`)." })
  @IsIn(ENGAGEMENT_KINDS)
  kind!: EngagementKind;

  @ApiProperty({ maxLength: 40 })
  @IsString()
  @MaxLength(40)
  id!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: ENGAGEMENT_LIMITS.qty, description: "Matériel : la quantité qui part (1 par défaut)." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(ENGAGEMENT_LIMITS.qty)
  qty?: number;
}

export class AssignDto {
  @ApiProperty({ maxLength: 40, description: "Incident ouvert, visible du compte." })
  @IsString()
  @MaxLength(40)
  incidentId!: string;

  @ApiPropertyOptional({ maxLength: ENGAGEMENT_LIMITS.missionChars, description: "Mission confiée, en clair." })
  @IsOptional()
  @IsString()
  @MaxLength(ENGAGEMENT_LIMITS.missionChars * 2)
  mission?: string;

  @ApiProperty({ type: [AssignItemDto], minItems: 1, maxItems: ENGAGEMENT_LIMITS.batch })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ENGAGEMENT_LIMITS.batch)
  @ValidateNested({ each: true })
  @Type(() => AssignItemDto)
  items!: AssignItemDto[];
}

export class ReleaseItemDto {
  @ApiProperty({ maxLength: 40, description: "Engagement `AF-n`." })
  @IsString()
  @MaxLength(40)
  id!: string;

  @ApiPropertyOptional({ enum: ["available", "rest", "maintenance"], description: "Personne : `available` ou `rest` ; véhicule : `available` ou `maintenance` (`available` par défaut)." })
  @IsOptional()
  @IsIn(["available", "rest", "maintenance"])
  back?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: ENGAGEMENT_LIMITS.qty, description: "Matériel : la quantité rentrée au parc (tout, par défaut ; le reste est consommé)." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(ENGAGEMENT_LIMITS.qty)
  returned?: number;
}

export class ReleaseDto {
  @ApiProperty({ type: [ReleaseItemDto], minItems: 1, maxItems: ENGAGEMENT_LIMITS.batch })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ENGAGEMENT_LIMITS.batch)
  @ValidateNested({ each: true })
  @Type(() => ReleaseItemDto)
  items!: ReleaseItemDto[];

  @ApiPropertyOptional({ maxLength: ENGAGEMENT_LIMITS.noteChars, description: "Observation (« Relève assurée par… », « Matériel endommagé »)." })
  @IsOptional()
  @IsString()
  @MaxLength(ENGAGEMENT_LIMITS.noteChars * 2)
  note?: string;
}
