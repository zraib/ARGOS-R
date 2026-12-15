// ============================================================================
// IRIS — DTO HTTP du relevé des dommages (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, grade 5 forcément inhabitable) sont celles
// du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { DAMAGE_LIMITS, HABITABILITIES, type Habitability } from "@/modules/damage/domain/damage";

export class ReassessmentDto {
  @ApiProperty({ minimum: 1, maximum: 5, description: "Grade de dommage EMS-98 : 1 négligeable … 5 destruction." })
  @IsInt()
  @Min(1)
  @Max(5)
  grade!: number;

  @ApiProperty({ enum: HABITABILITIES, description: "ok : habitable ; restricted : accès restreint ; no : inhabitable (obligatoire au grade 5)." })
  @IsIn(HABITABILITIES)
  habitability!: Habitability;

  @ApiPropertyOptional({ maxLength: DAMAGE_LIMITS.noteChars, description: "Observation libre." })
  @IsOptional()
  @IsString()
  @MaxLength(DAMAGE_LIMITS.noteChars * 2)
  note?: string;
}

export class NewAssessmentDto extends ReassessmentDto {
  @ApiProperty({ maxLength: DAMAGE_LIMITS.buildingChars, description: "Type de bâtiment ou d'ouvrage." })
  @IsString()
  @MaxLength(DAMAGE_LIMITS.buildingChars * 2)
  building!: string;

  @ApiProperty({ maxLength: DAMAGE_LIMITS.zoneChars, description: "Lieu : douar, commune, quartier." })
  @IsString()
  @MaxLength(DAMAGE_LIMITS.zoneChars * 2)
  zone!: string;
}
