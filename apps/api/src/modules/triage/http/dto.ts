// ============================================================================
// IRIS — DTO HTTP du triage de masse (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, étiquette unique, point ouvert, passages
// d'étape permis) sont celles du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional, OmitType } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { CARE_SPECIALTIES } from "@/modules/field-hospitals/domain/care-specialties";
import { HospitalDeathDto } from "@/modules/domain/dto";
import { BED_SITE_KINDS, TRIAGE_COLORS, TRIAGE_LIMITS, TRIAGE_MOVES, type BedSiteKind, type TriageColor, type TriageMove } from "@/modules/triage/domain/triage";

export class NewPointDto {
  @ApiProperty({ maxLength: TRIAGE_LIMITS.nameChars, description: "Nom du point de tri (« PMA Amizmiz »)." })
  @IsString()
  @MaxLength(TRIAGE_LIMITS.nameChars * 2)
  name!: string;

  @ApiPropertyOptional({ example: "INC-2616", description: "L'incident servi, parmi `opensFor`." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  incidentId?: string;

  @ApiPropertyOptional({ example: "FH-1", description: "L'hôpital de campagne dont le point trie les arrivées : celui du compte." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  fieldHospitalId?: string;
}

export class PointChangeDto {
  @ApiPropertyOptional({ maxLength: TRIAGE_LIMITS.nameChars, description: "Nouveau nom." })
  @IsOptional()
  @IsString()
  @MaxLength(TRIAGE_LIMITS.nameChars * 2)
  name?: string;

  @ApiPropertyOptional({ description: "true : rouvrir le point ; false : le fermer (plus d'enregistrement)." })
  @IsOptional()
  @IsBoolean()
  open?: boolean;
}

export class NewVictimDto {
  @ApiProperty({ maxLength: TRIAGE_LIMITS.tagChars, description: "Numéro de l'étiquette accrochée sur la victime (unique)." })
  @IsString()
  @MaxLength(TRIAGE_LIMITS.tagChars * 2)
  tag!: string;

  @ApiProperty({ enum: TRIAGE_COLORS, description: "Catégorie START." })
  @IsIn(TRIAGE_COLORS)
  color!: TriageColor;

  @ApiProperty({ description: "Point de tri ouvert où la victime est enregistrée (« TP-1 »)." })
  @IsString()
  @MaxLength(40)
  pointId!: string;

  @ApiPropertyOptional({ maxLength: TRIAGE_LIMITS.noteChars, description: "Observation : lésions, gestes faits." })
  @IsOptional()
  @IsString()
  @MaxLength(TRIAGE_LIMITS.noteChars * 2)
  note?: string;

  @ApiPropertyOptional({ description: "La victime est un militaire : un hôpital militaire lui est proposé d'abord. Tu aux comptes civils." })
  @IsOptional()
  @IsBoolean()
  military?: boolean;

  @ApiPropertyOptional({ enum: CARE_SPECIALTIES, description: "Le service dont elle a besoin." })
  @IsOptional()
  @IsIn(CARE_SPECIALTIES)
  specialty?: string;
}

export class RetriageDto {
  @ApiProperty({ enum: TRIAGE_COLORS, description: "Catégorie après le nouveau tri (la même la confirme)." })
  @IsIn(TRIAGE_COLORS)
  color!: TriageColor;

  @ApiPropertyOptional({ maxLength: TRIAGE_LIMITS.noteChars, description: "Observation mise à jour ; absente, elle reste telle quelle." })
  @IsOptional()
  @IsString()
  @MaxLength(TRIAGE_LIMITS.noteChars * 2)
  note?: string;

  @ApiPropertyOptional({ enum: ["", ...CARE_SPECIALTIES], description: "Le service dont elle a besoin ; vide, aucun ; absent, inchangé." })
  @IsOptional()
  @IsIn(["", ...CARE_SPECIALTIES])
  specialty?: string;
}

export class AskBedDto {
  @ApiProperty({ enum: BED_SITE_KINDS })
  @IsIn(BED_SITE_KINDS)
  kind!: BedSiteKind;

  @ApiProperty({ example: "H4" })
  @IsString()
  @MaxLength(40)
  id!: string;
}

export class BedAnswerDto {
  @ApiProperty({ description: "true : le lit est réservé ; false : l'établissement ne peut pas la recevoir." })
  @IsBoolean()
  accept!: boolean;

  @ApiPropertyOptional({ maxLength: TRIAGE_LIMITS.reasonChars, description: "Pourquoi ; requis pour refuser." })
  @IsOptional()
  @IsString()
  @MaxLength(TRIAGE_LIMITS.reasonChars * 2)
  reason?: string;
}

export class MoveDto {
  @ApiProperty({
    enum: TRIAGE_MOVES,
    description:
      "`depart` : elle part vers le lit réservé ; `arrive` : elle est arrivée ; `return` : elle revient d'où elle était partie ; `admit` : elle est admise dans l'hôpital de campagne qui l'a triée ; `release` : elle est laissée libre.",
  })
  @IsIn(TRIAGE_MOVES)
  move!: TriageMove;
}

/** Le mort et la morgue qui le reçoit ; l'opération et le côté viennent de sa fiche. */
export class EntrustBodyDto extends OmitType(HospitalDeathDto, ["incidentId", "military", "reference", "identifiedAs"] as const) {}
