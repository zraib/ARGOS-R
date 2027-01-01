// ============================================================================
// IRIS — DTO HTTP de la file du répartiteur (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, point valide, besoin encore ouvert, unité
// libre) sont celles du domaine et du cas d'usage ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional, OmitType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { NEED_KINDS, NEED_LIMITS, NEED_SIDES, NEED_URGENCIES, type NeedKind, type NeedSide, type NeedUrgency } from "@/modules/dispatch/domain/needs";
import { NewTransportDto } from "@/modules/transport/http/dto";

export class NewNeedDto {
  @ApiProperty({ enum: NEED_KINDS, description: "Nature du besoin : vivres et matériel, évacuation sanitaire, moyens médicaux, unités, places d'abri. Elle désigne la cellule qui le traite." })
  @IsIn(NEED_KINDS)
  kind!: NeedKind;

  @ApiProperty({ enum: NEED_URGENCIES, description: "Urgence, de la plus forte à la plus faible." })
  @IsIn(NEED_URGENCIES)
  urgency!: NeedUrgency;

  @ApiProperty({ maxLength: NEED_LIMITS.labelChars, description: "Ce qui est demandé, et où." })
  @IsString()
  @MaxLength(NEED_LIMITS.labelChars * 2)
  label!: string;

  @ApiProperty({ maxLength: 40, description: "L'incident (INC-…), qui doit exister et être visible du compte." })
  @IsString()
  @MaxLength(40)
  incidentId!: string;

  @ApiPropertyOptional({
    type: "array",
    items: { type: "number" },
    minItems: 2,
    maxItems: 2,
    description: "Où servir le besoin [longitude, latitude] ; par défaut, le point de l'incident.",
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  target?: [number, number];

  @ApiPropertyOptional({ enum: NEED_SIDES, default: "military", description: "À qui l'on demande : au PC FAR, ou au COIA tant qu'aucun PC FAR n'est activé (military) ; au PC opérationnel (civil)." })
  @IsOptional()
  @IsIn(NEED_SIDES)
  to?: NeedSide;
}

/** L'article d'un stock d'hôpital de campagne qu'une demande veut regarnir. */
export class NeedSupplyDto {
  @ApiProperty({ maxLength: 40, description: "L'article (ART-…), au stock de l'hôpital de campagne du compte." })
  @IsString()
  @MaxLength(40)
  itemId!: string;

  @ApiProperty({ minimum: 1, maximum: 100_000 })
  @IsInt()
  @Min(1)
  @Max(100_000)
  qty!: number;
}

/** Ce qu'un responsable demande au nom de son entité : ni le destinataire ni le point ne se choisissent. */
export class EntityRequestDto extends OmitType(NewNeedDto, ["target", "to"] as const) {
  @ApiPropertyOptional({ type: NeedSupplyDto, description: "Hôpital de campagne : l'article de son stock à regarnir (ADR 0056)." })
  @IsOptional()
  @ValidateNested()
  @Type(() => NeedSupplyDto)
  supply?: NeedSupplyDto;
}

export class ServeNeedDto {
  @ApiProperty({ maxLength: 40, description: "L'unité engagée (U…)." })
  @IsString()
  @MaxLength(40)
  unitId!: string;

  @ApiProperty({ maxLength: NEED_LIMITS.noteChars, description: "Motif de l'engagement, repris dans l'ordre émis." })
  @IsString()
  @MaxLength(NEED_LIMITS.noteChars * 2)
  reason!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 10080, description: "Délai d'arrivée annoncé, en minutes entières." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10080)
  etaMin?: number;
}

/** Le convoi qui répond à une demande : l'opération est celle de la demande. */
export class ConvoyForNeedDto extends OmitType(NewTransportDto, ["incidentId"] as const) {}

export class SettleNeedDto {
  @ApiProperty({ maxLength: NEED_LIMITS.noteChars, description: "Ce qui a été fait pour répondre au besoin, sans engager d'unité." })
  @IsString()
  @MaxLength(NEED_LIMITS.noteChars * 2)
  note!: string;
}

export class ForwardNeedDto {
  @ApiPropertyOptional({ maxLength: NEED_LIMITS.noteChars, description: "Ce qu'on ajoute pour le niveau au-dessus." })
  @IsOptional()
  @IsString()
  @MaxLength(NEED_LIMITS.noteChars * 2)
  note?: string;
}

export class CancelNeedDto {
  @ApiProperty({ maxLength: NEED_LIMITS.noteChars, description: "Pourquoi le besoin quitte la file (doublon, couvert autrement, sans objet)." })
  @IsString()
  @MaxLength(NEED_LIMITS.noteChars * 2)
  reason!: string;
}
