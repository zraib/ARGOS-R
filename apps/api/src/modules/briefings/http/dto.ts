import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { BRIEFING_LIMITS } from "@/modules/briefings/domain/briefings";

const MAX = BRIEFING_LIMITS.part;

export class BriefingPartsDto {
  @ApiProperty({ maxLength: MAX, description: "Où en est l'opération ; une ligne par point" })
  @IsString() @MinLength(1) @MaxLength(MAX)
  situation!: string;

  @ApiPropertyOptional({ maxLength: MAX, description: "Les actions entreprises" })
  @IsOptional() @IsString() @MaxLength(MAX)
  taken?: string;

  @ApiPropertyOptional({ maxLength: MAX, description: "L'anticipation : ce qui s'annonce" })
  @IsOptional() @IsString() @MaxLength(MAX)
  ahead?: string;

  @ApiPropertyOptional({ maxLength: MAX, description: "Les objectifs" })
  @IsOptional() @IsString() @MaxLength(MAX)
  aims?: string;

  @ApiPropertyOptional({ maxLength: MAX, description: "Le concept d'opération" })
  @IsOptional() @IsString() @MaxLength(MAX)
  concept?: string;

  @ApiPropertyOptional({ maxLength: MAX, description: "Les actions à entreprendre, la plus pressante d'abord" })
  @IsOptional() @IsString() @MaxLength(MAX)
  next?: string;
}

export class WithdrawBriefingDto {
  @ApiProperty({ maxLength: BRIEFING_LIMITS.reason, description: "Pourquoi ce briefing est retiré" })
  @IsString() @MinLength(1) @MaxLength(BRIEFING_LIMITS.reason)
  reason!: string;
}
