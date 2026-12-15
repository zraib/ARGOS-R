// ============================================================================
// IRIS — DTO HTTP du triage de masse (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, étiquette unique, point ouvert, passages
// d'étape permis) sont celles du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { TRIAGE_COLORS, TRIAGE_LIMITS, TRIAGE_STAGES, type TriageColor, type TriageStage } from "@/modules/triage/domain/triage";

export class NewPointDto {
  @ApiProperty({ maxLength: TRIAGE_LIMITS.nameChars, description: "Nom du point de tri (« PMA Amizmiz »)." })
  @IsString()
  @MaxLength(TRIAGE_LIMITS.nameChars * 2)
  name!: string;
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
}

export class MoveDto {
  @ApiProperty({
    enum: TRIAGE_STAGES,
    description:
      "Étape visée. Passages permis : site → evacuating | released ; evacuating → hospital | site. Une victime en catégorie noire ne quitte pas le point.",
  })
  @IsIn(TRIAGE_STAGES)
  stage!: TriageStage;

  @ApiPropertyOptional({
    maxLength: TRIAGE_LIMITS.destinationChars,
    description: "Destination : requise pour une évacuation ; pour une admission, la confirme ou la corrige.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(TRIAGE_LIMITS.destinationChars * 2)
  destination?: string;
}
