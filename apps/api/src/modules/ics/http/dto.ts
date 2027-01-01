// ============================================================================
// IRIS — DTO HTTP des formulaires ICS (validation de surface et documentation)
//
// Les règles fines (rubriques propres à chaque nature, texte nettoyé, passages
// d'état permis, formulaire figé une fois approuvé) sont celles du domaine ;
// ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsObject, IsOptional, IsString, MaxLength } from "class-validator";
import { ICS_KINDS, ICS_LIMITS, ICS_SECTIONS, ICS_STATUSES, type IcsKind, type IcsStatus } from "@/modules/ics/domain/ics";

const SECTIONS_DOC = `Rubriques, par nature : ${Object.entries(ICS_SECTIONS)
  .map(([kind, keys]) => `${kind} → ${keys.join(", ")}`)
  .join(" ; ")}. Chacune ${ICS_LIMITS.sectionChars} caractères au plus.`;

export class IcsContentDto {
  @ApiPropertyOptional({ maxLength: ICS_LIMITS.periodChars, description: "Période opérationnelle, en texte libre (« J0 07:00 → 19:00 »)." })
  @IsOptional()
  @IsString()
  @MaxLength(ICS_LIMITS.periodChars * 2)
  period?: string;

  @ApiPropertyOptional({
    type: "object",
    additionalProperties: { type: "string" },
    description: `${SECTIONS_DOC} Seules les rubriques données changent.`,
  })
  @IsOptional()
  @IsObject()
  sections?: Record<string, unknown>;
}

export class NewIcsFormDto extends IcsContentDto {
  @ApiProperty({ enum: ICS_KINDS, description: "Nature du formulaire, par son numéro ICS." })
  @IsIn(ICS_KINDS)
  kind!: IcsKind;

  @ApiProperty({ maxLength: 40, description: "L'incident documenté (INC-…), qui doit exister et être visible du compte." })
  @IsString()
  @MaxLength(40)
  incidentId!: string;
}

export class IcsStatusDto {
  @ApiProperty({
    enum: ICS_STATUSES,
    description: "Nouvel état. Passages permis : draft → review ; review → approved | draft ; approved → review.",
  })
  @IsIn(ICS_STATUSES)
  status!: IcsStatus;

  @ApiPropertyOptional({ maxLength: ICS_LIMITS.noteChars, description: "Pourquoi le formulaire est renvoyé en brouillon : requis quand un autre l'a soumis." })
  @IsOptional()
  @IsString()
  @MaxLength(ICS_LIMITS.noteChars * 2)
  note?: string;
}
