import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { LOG_AUDIENCES, LOG_LIMITS, type LogAudience } from "@/modules/logbook/domain/logbook";

export class LogEntryDto {
  @ApiProperty({ description: "L'heure des faits (ISO 8601), pas celle de la saisie", example: "2027-01-01T09:30:00.000Z" })
  @IsISO8601()
  at!: string;

  @ApiPropertyOptional({ maxLength: LOG_LIMITS.text, description: "Ce qui s'est passé" })
  @IsOptional() @IsString() @MaxLength(LOG_LIMITS.text)
  event?: string;

  @ApiPropertyOptional({ maxLength: LOG_LIMITS.text, description: "Ce qui a été fait, ou décidé" })
  @IsOptional() @IsString() @MaxLength(LOG_LIMITS.text)
  action?: string;

  @ApiPropertyOptional({ maxLength: LOG_LIMITS.source, description: "D'où on le tient", example: "Radio, équipe de Tizi N'Test" })
  @IsOptional() @IsString() @MaxLength(LOG_LIMITS.source)
  source?: string;

  @ApiPropertyOptional({ enum: LOG_AUDIENCES, description: "side : mon côté · all : l'autre côté le lit aussi. Par défaut, mon côté." })
  @IsOptional() @IsIn(LOG_AUDIENCES)
  audience?: LogAudience;
}

export class StrikeLogEntryDto {
  @ApiProperty({ maxLength: LOG_LIMITS.reason, description: "Pourquoi cette ligne est rayée" })
  @IsString() @MinLength(1) @MaxLength(LOG_LIMITS.reason)
  reason!: string;
}
