// ============================================================================
// IRIS — DTO HTTP du relevé des dommages (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, grade 5 forcément inhabitable) sont celles
// du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional, IntersectionType, OmitType, PartialType } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { DAMAGE_KINDS, DAMAGE_LIMITS, HABITABILITIES, type DamageKind, type Habitability } from "@/modules/damage/domain/damage";
import { CreateOrderDto } from "@/modules/orders/http/dto";

export class ReassessmentDto {
  @ApiProperty({ minimum: 1, maximum: 5, description: "Grade de dommage EMS-98 : 1 négligeable … 5 destruction." })
  @IsInt()
  @Min(1)
  @Max(5)
  grade!: number;

  @ApiProperty({ enum: HABITABILITIES, description: "ok : habitable ; restricted : accès restreint ; no : inhabitable (obligatoire au grade 5)." })
  @IsIn(HABITABILITIES)
  habitability!: Habitability;

  @ApiPropertyOptional({ minimum: 0, maximum: DAMAGE_LIMITS.displaced, description: "Personnes à reloger à l'heure du constat ; ignoré pour un lieu où l'on peut rester." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAMAGE_LIMITS.displaced)
  displaced?: number;

  @ApiPropertyOptional({ maxLength: DAMAGE_LIMITS.noteChars, description: "Observation libre." })
  @IsOptional()
  @IsString()
  @MaxLength(DAMAGE_LIMITS.noteChars * 2)
  note?: string;
}

/** Ce qu'est la fiche, et où. */
class SiteDto {
  @ApiProperty({ maxLength: 40, description: "L'opération (INC-…), en cours et visible du compte." })
  @IsString()
  @MaxLength(40)
  incidentId!: string;

  @ApiProperty({ enum: DAMAGE_KINDS, description: "housing : habitation ; public : établissement qui reçoit du public ; health : lieu de soins ; road : route ou pont ; network : eau, électricité, téléphone ; other : autre." })
  @IsIn(DAMAGE_KINDS)
  kind!: DamageKind;

  @ApiProperty({ maxLength: DAMAGE_LIMITS.buildingChars, description: "Type de bâtiment ou d'ouvrage." })
  @IsString()
  @MaxLength(DAMAGE_LIMITS.buildingChars * 2)
  building!: string;

  @ApiProperty({ maxLength: DAMAGE_LIMITS.zoneChars, description: "Lieu : douar, commune, quartier." })
  @IsString()
  @MaxLength(DAMAGE_LIMITS.zoneChars * 2)
  zone!: string;

  @ApiProperty({ type: "array", items: { type: "number" }, minItems: 2, maxItems: 2, description: "Le point [longitude, latitude]." })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  ll!: [number, number];
}

export class NewAssessmentDto extends IntersectionType(ReassessmentDto, SiteDto) {}

/** Ce qui n'est pas donné reste. */
export class RelocateDto extends PartialType(SiteDto) {}

/** Le travail qui remet un lieu en état : l'opération est celle de la fiche. */
export class RepairDto extends OmitType(CreateOrderDto, ["incidentId"] as const) {}
