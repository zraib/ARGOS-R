import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { READING_RULES } from "@/modules/capacity-history/domain/readings";

export class HistoryQuery {
  @ApiPropertyOptional({
    description: "Durée demandée, en heures",
    minimum: 1,
    maximum: READING_RULES.keepHours,
    default: READING_RULES.defaultHours,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(READING_RULES.keepHours)
  hours?: number;
}
