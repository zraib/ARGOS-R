import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { POINT_AUDIENCES, POINT_LIMITS, POINT_STATES, type PointAudience, type PointState } from "@/modules/points/domain/points";

export class PublishPointDto {
  @ApiProperty({ example: "INC-2616" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;

  @ApiProperty({ enum: POINT_AUDIENCES, description: "coia : synthèse au COIA · civil : point de situation aux autorités civiles" })
  @IsIn(POINT_AUDIENCES)
  audience!: PointAudience;

  @ApiProperty({ enum: POINT_STATES, description: "Où en est l'opération" })
  @IsIn(POINT_STATES)
  state!: PointState;

  @ApiProperty({ maxLength: POINT_LIMITS.situation })
  @IsString() @MinLength(1) @MaxLength(POINT_LIMITS.situation)
  situation!: string;

  @ApiPropertyOptional({ maxLength: POINT_LIMITS.line, description: "Ce qui est en cours" })
  @IsOptional() @IsString() @MaxLength(POINT_LIMITS.line)
  actions?: string;

  @ApiPropertyOptional({ maxLength: POINT_LIMITS.line, description: "Au COIA, ce qui manque ; aux autorités civiles, ce qu'on attend d'elles" })
  @IsOptional() @IsString() @MaxLength(POINT_LIMITS.line)
  asks?: string;

  @ApiPropertyOptional({ description: "Heure du prochain point (ISO 8601)" })
  @IsOptional() @IsISO8601()
  nextAt?: string;
}
