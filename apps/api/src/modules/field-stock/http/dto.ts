import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import {
  STOCK_FAMILIES,
  STOCK_GESTURES,
  STOCK_LIMITS,
  STOCK_UNITS,
  type StockFamily,
  type StockGesture,
  type StockUnit,
} from "@/modules/field-stock/domain/field-stock";

export class NewStockItemDto {
  @ApiProperty({ maxLength: STOCK_LIMITS.name, example: "Sang O négatif" })
  @IsString() @MinLength(1) @MaxLength(STOCK_LIMITS.name)
  name!: string;

  @ApiProperty({ enum: STOCK_FAMILIES, description: "Médicaments, sang, oxygène, pansements et solutés, matériel stérile, eau et vivres" })
  @IsIn(STOCK_FAMILIES)
  family!: StockFamily;

  @ApiProperty({ enum: STOCK_UNITS, description: "En quoi l'article se compte" })
  @IsIn(STOCK_UNITS)
  unit!: StockUnit;

  @ApiProperty({ minimum: 0, maximum: STOCK_LIMITS.qty, description: "En dessous, l'article manque" })
  @IsInt() @Min(0) @Max(STOCK_LIMITS.qty)
  low!: number;

  @ApiPropertyOptional({ minimum: 0, maximum: STOCK_LIMITS.qty, default: 0, description: "Ce qu'il y en a déjà" })
  @IsOptional() @IsInt() @Min(0) @Max(STOCK_LIMITS.qty)
  qty?: number;
}

/** La quantité ne se change pas ici : elle bouge par un bon. */
export class StockItemChangeDto extends PartialType(OmitType(NewStockItemDto, ["qty"] as const)) {}

export class StockSlipRowDto {
  @ApiProperty({ maxLength: 40, example: "ART-1" })
  @IsString() @MaxLength(40)
  itemId!: string;

  @ApiProperty({ minimum: 0, maximum: STOCK_LIMITS.qty, description: "La quantité qui bouge ; pour un comptage, ce qu'il y a sur l'étagère" })
  @IsInt() @Min(0) @Max(STOCK_LIMITS.qty)
  qty!: number;
}

export class NewStockSlipDto {
  @ApiProperty({ enum: STOCK_GESTURES, description: "Reçu, utilisé par les soins, cédé, compté" })
  @IsIn(STOCK_GESTURES)
  kind!: StockGesture;

  @ApiProperty({ type: [StockSlipRowDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(STOCK_LIMITS.rows) @ValidateNested({ each: true }) @Type(() => StockSlipRowDto)
  rows!: StockSlipRowDto[];

  @ApiPropertyOptional({ maxLength: STOCK_LIMITS.place, description: "Reçu : d'où ; cédé : où. Obligatoire dans ces deux cas." })
  @IsOptional() @IsString() @MaxLength(STOCK_LIMITS.place)
  place?: string;

  @ApiPropertyOptional({ maxLength: STOCK_LIMITS.note })
  @IsOptional() @IsString() @MaxLength(STOCK_LIMITS.note)
  note?: string;

  @ApiPropertyOptional({ maxLength: 40, description: "Reçu : la demande que cette arrivée referme", example: "REQ-12" })
  @IsOptional() @IsString() @MaxLength(40)
  needId?: string;
}
