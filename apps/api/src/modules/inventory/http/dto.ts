// ============================================================================
// IRIS — DTO HTTP du journal des mouvements de stock (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, champs requis selon la nature, stock
// suffisant, parc du compte) sont celles du domaine et du cas d'usage ; ici,
// la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { MOVEMENT_LIMITS, MOVEMENT_TYPES, type MovementType } from "@/modules/inventory/domain/movements";

export class NewMovementDto {
  @ApiProperty({
    enum: MOVEMENT_TYPES,
    description: "Entrée (le parc reçoit), sortie (le parc envoie), transfert (vers un autre parc) ou correction (le stock compté).",
  })
  @IsIn(MOVEMENT_TYPES)
  type!: MovementType;

  @ApiProperty({ maxLength: 40, description: "L'article (EQ-…) dont le stock varie : celui du parc qui reçoit pour une entrée, qui envoie sinon." })
  @IsString()
  @MaxLength(40)
  itemId!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MOVEMENT_LIMITS.qty, description: "Entrée, sortie, transfert : la quantité." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MOVEMENT_LIMITS.qty)
  qty?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: MOVEMENT_LIMITS.qty, description: "Correction : le stock compté." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MOVEMENT_LIMITS.qty)
  counted?: number;

  @ApiPropertyOptional({ maxLength: MOVEMENT_LIMITS.placeChars, description: "Entrée : d'où vient le matériel. Sortie : où il va." })
  @IsOptional()
  @IsString()
  @MaxLength(MOVEMENT_LIMITS.placeChars * 2)
  place?: string;

  @ApiPropertyOptional({ maxLength: 40, description: "Transfert : le parc qui reçoit (identifiant de son unité, U…)." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  toUnitId?: string;

  @ApiPropertyOptional({ maxLength: 40, description: "Sortie : l'incident pour lequel le matériel part (INC-…), visible du compte." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  incidentId?: string;

  @ApiPropertyOptional({ maxLength: MOVEMENT_LIMITS.noteChars, description: "Note libre ; requise pour une correction (pourquoi le stock compté diffère)." })
  @IsOptional()
  @IsString()
  @MaxLength(MOVEMENT_LIMITS.noteChars * 2)
  note?: string;
}
