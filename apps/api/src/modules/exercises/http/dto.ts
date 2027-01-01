import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { EXERCISE_LIMITS, EXERCISE_STARTS, type ExerciseStart } from "@/modules/exercises/domain/exercise";

export class NewExerciseDto {
  @ApiProperty({ maxLength: EXERCISE_LIMITS.name, example: "Séisme de nuit à Al Haouz" })
  @IsString() @MinLength(1) @MaxLength(EXERCISE_LIMITS.name)
  name!: string;

  @ApiPropertyOptional({ maxLength: EXERCISE_LIMITS.goal, description: "Ce qu'on veut éprouver" })
  @IsOptional() @IsString() @MaxLength(EXERCISE_LIMITS.goal)
  goal?: string;

  @ApiProperty({ enum: EXERCISE_STARTS, description: "`means` : les moyens réels de la station, sans incident. `sample` : la situation de démonstration." })
  @IsIn(EXERCISE_STARTS)
  start!: ExerciseStart;

  @ApiPropertyOptional({ example: "SIM-3", description: "Le scénario du registre que l'exercice joue (ADR 0108). Le compte doit lire le registre des scénarios." })
  @IsOptional() @IsString() @Matches(/^SIM-\d{1,9}$/)
  scenarioId?: string;
}

export class CloseExerciseDto {
  @ApiPropertyOptional({ maxLength: EXERCISE_LIMITS.lesson, description: "Ce qu'on en retient" })
  @IsOptional() @IsString() @MaxLength(EXERCISE_LIMITS.lesson)
  lesson?: string;
}
