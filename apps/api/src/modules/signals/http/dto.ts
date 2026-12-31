import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { SIGNAL_LIMITS, SIGNAL_SEVERITIES, SIGNAL_SOURCES, type SignalSeverity, type SignalSource } from "@/modules/signals/domain/signals";
import { REGIONS_MA } from "@/modules/domain/provinces.data";

export class NewSignalDto {
  @ApiProperty({ example: "landslide", description: "Un type du catalogue des incidents" })
  @IsString() @MinLength(1) @MaxLength(60)
  type!: string;

  @ApiProperty({ maxLength: SIGNAL_LIMITS.title })
  @IsString() @MinLength(1) @MaxLength(SIGNAL_LIMITS.title)
  title!: string;

  @ApiPropertyOptional({ maxLength: SIGNAL_LIMITS.desc })
  @IsOptional() @IsString() @MaxLength(SIGNAL_LIMITS.desc)
  desc?: string;

  @ApiProperty({ enum: SIGNAL_SEVERITIES })
  @IsIn(SIGNAL_SEVERITIES)
  sev!: SignalSeverity;

  @ApiProperty({ enum: SIGNAL_SOURCES, description: "seen : vu sur place · told : rapporté · partner : reçu d'un partenaire" })
  @IsIn(SIGNAL_SOURCES)
  source!: SignalSource;

  @ApiProperty({ enum: REGIONS_MA })
  @IsIn(REGIONS_MA)
  region!: string;

  @ApiPropertyOptional({ maxLength: SIGNAL_LIMITS.place, description: "Commune, douar, route…" })
  @IsOptional() @IsString() @MaxLength(SIGNAL_LIMITS.place)
  place?: string;

  @ApiProperty({ type: [Number], description: "[lng, lat]" })
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll!: [number, number];
}

export class ConfirmSignalDto {
  @ApiPropertyOptional({ description: "Type retenu ; absent, celui du signalement" })
  @IsOptional() @IsString() @MaxLength(60) type?: string;
  @ApiPropertyOptional({ maxLength: SIGNAL_LIMITS.title }) @IsOptional() @IsString() @MaxLength(SIGNAL_LIMITS.title) title?: string;
  @ApiPropertyOptional({ enum: SIGNAL_SEVERITIES }) @IsOptional() @IsIn(SIGNAL_SEVERITIES) sev?: SignalSeverity;
  @ApiPropertyOptional({ maxLength: SIGNAL_LIMITS.note }) @IsOptional() @IsString() @MaxLength(SIGNAL_LIMITS.note) note?: string;
}

export class AttachSignalDto {
  @ApiProperty({ example: "INC-2616" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;
  @ApiPropertyOptional({ maxLength: SIGNAL_LIMITS.note }) @IsOptional() @IsString() @MaxLength(SIGNAL_LIMITS.note) note?: string;
}

export class RejectSignalDto {
  @ApiProperty({ maxLength: SIGNAL_LIMITS.note, description: "Lue par celui qui a signalé" })
  @IsString() @MinLength(1) @MaxLength(SIGNAL_LIMITS.note)
  note!: string;
}
