// ============================================================================
// IRIS — DTO HTTP des mouvements de transport (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, position sur le globe, véhicule au parc,
// geste permis dans l'état du mouvement) sont celles du domaine et du cas
// d'usage ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { TRANSPORT_KINDS, TRANSPORT_LIMITS, type TransportKind } from "@/modules/transport/domain/movement";

const LL = {
  type: "array",
  items: { type: "number" },
  minItems: 2,
  maxItems: 2,
} as const;

export class TransportPlaceDto {
  @ApiProperty({ maxLength: TRANSPORT_LIMITS.placeChars, description: "Nom du lieu." })
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.placeChars * 2)
  label!: string;

  @ApiProperty({ ...LL, description: "Position [longitude, latitude]." })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  ll!: [number, number];
}

/** Champs communs à l'inscription et à la modification. */
class TransportFieldsDto {
  @ApiPropertyOptional({ enum: TRANSPORT_KINDS, description: "Nature : logistique, sauvetage, évacuation sanitaire, ravitaillement, autre." })
  @IsOptional()
  @IsIn(TRANSPORT_KINDS)
  kind?: TransportKind;

  @ApiPropertyOptional({ maxLength: TRANSPORT_LIMITS.meansChars, description: "Moyens en clair, pour ce que le parc des unités ne nomme pas." })
  @IsOptional()
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.meansChars * 2)
  means?: string;

  @ApiPropertyOptional({ type: [String], maxItems: TRANSPORT_LIMITS.vehicles, description: "Véhicules nommés du parc des unités (VH-…)." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TRANSPORT_LIMITS.vehicles)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  vehicleIds?: string[];

  @ApiPropertyOptional({ example: "TRC-3", maxLength: 40, description: "Itinéraire tracé sur la carte que le convoi suit (ADR 0073) ; chaîne vide : aucun." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  routeId?: string;

  @ApiPropertyOptional({ maxLength: TRANSPORT_LIMITS.cargoChars, description: "Ce qui est transporté." })
  @IsOptional()
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.cargoChars * 2)
  cargo?: string;

  @ApiPropertyOptional({ maxLength: TRANSPORT_LIMITS.noteChars, description: "Observation libre." })
  @IsOptional()
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.noteChars * 2)
  note?: string;
}

/** Une ligne prise dans un parc. */
export class TransportStockDto {
  @ApiProperty({ example: "EQ-12", maxLength: 40, description: "L'article du parc (EQ-…)." })
  @IsString()
  @MaxLength(40)
  id!: string;

  @ApiProperty({ minimum: 1, maximum: 100_000, description: "La quantité qui part." })
  @IsInt()
  @Min(1)
  @Max(100_000)
  qty!: number;
}

export class NewTransportDto extends TransportFieldsDto {
  @ApiProperty({ maxLength: 40, description: "L'incident (INC-…), qui doit exister et être visible du compte." })
  @IsString()
  @MaxLength(40)
  incidentId!: string;

  @ApiProperty({ maxLength: TRANSPORT_LIMITS.labelChars, description: "Libellé du mouvement (« Convoi LOG-1 »)." })
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.labelChars * 2)
  label!: string;

  @ApiProperty({ type: TransportPlaceDto, description: "Point de départ." })
  @ValidateNested()
  @Type(() => TransportPlaceDto)
  origin!: TransportPlaceDto;

  @ApiProperty({ type: TransportPlaceDto, description: "Destination." })
  @ValidateNested()
  @Type(() => TransportPlaceDto)
  destination!: TransportPlaceDto;

  @ApiProperty({ minimum: 1, maximum: TRANSPORT_LIMITS.maxMinutes, description: "Durée de trajet prévue, en minutes entières." })
  @IsInt()
  @Min(1)
  @Max(TRANSPORT_LIMITS.maxMinutes)
  durationMin!: number;

  @ApiPropertyOptional({ description: "Le mouvement part à l'instant (sinon il est inscrit prévu)." })
  @IsOptional()
  @IsBoolean()
  depart?: boolean;

  @ApiPropertyOptional({ type: [TransportStockDto], maxItems: 40, description: "Matériel pris dans les parcs des unités : engagé sur l'opération, il rentre si le mouvement est annulé." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => TransportStockDto)
  stock?: TransportStockDto[];
}

export class TransportChangeDto extends TransportFieldsDto {
  @ApiPropertyOptional({ maxLength: TRANSPORT_LIMITS.labelChars, description: "Libellé du mouvement." })
  @IsOptional()
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.labelChars * 2)
  label?: string;

  @ApiPropertyOptional({ type: TransportPlaceDto, description: "Point de départ." })
  @IsOptional()
  @ValidateNested()
  @Type(() => TransportPlaceDto)
  origin?: TransportPlaceDto;

  @ApiPropertyOptional({ type: TransportPlaceDto, description: "Destination." })
  @IsOptional()
  @ValidateNested()
  @Type(() => TransportPlaceDto)
  destination?: TransportPlaceDto;

  @ApiPropertyOptional({ minimum: 1, maximum: TRANSPORT_LIMITS.maxMinutes, description: "Durée de trajet prévue, en minutes (avant le départ seulement)." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(TRANSPORT_LIMITS.maxMinutes)
  durationMin?: number;
}

export class TransportReportDto {
  @ApiPropertyOptional({ ...LL, description: "Position du moment [longitude, latitude]." })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ minimum: 0, maximum: TRANSPORT_LIMITS.maxMinutes, description: "Temps restant annoncé, en minutes : il déplace l'arrivée attendue." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(TRANSPORT_LIMITS.maxMinutes)
  etaMin?: number;

  @ApiPropertyOptional({ maxLength: TRANSPORT_LIMITS.noteChars, description: "Observation (route coupée, panne, halte…)." })
  @IsOptional()
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.noteChars * 2)
  note?: string;
}

export class CancelTransportDto {
  @ApiProperty({ maxLength: TRANSPORT_LIMITS.noteChars, description: "Pourquoi le mouvement est annulé." })
  @IsString()
  @MaxLength(TRANSPORT_LIMITS.noteChars * 2)
  reason!: string;
}
