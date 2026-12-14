// ============================================================================
// IRIS — DTO HTTP de l'assistant (validation de surface et documentation)
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { LIMITS } from "@/modules/assistant/domain/tasks";
import { SETTINGS_LIMITS } from "@/modules/assistant/domain/settings";

const LANGS = ["fr", "en", "ar"] as const;

/** Un message de la conversation : l'opérateur ou l'assistant, jamais une consigne système. */
export class ConversationMessageDto {
  @ApiProperty({ enum: ["user", "assistant"] })
  @IsIn(["user", "assistant"])
  role!: "user" | "assistant";

  @ApiProperty({ maxLength: LIMITS.messageChars })
  @IsString()
  @MaxLength(LIMITS.messageChars)
  content!: string;
}

/** Une question au Copilot. */
export class CopilotRequestDto {
  @ApiProperty({ description: "La question de l'opérateur, telle qu'elle figure dans le dernier message.", maxLength: 4_000 })
  @IsString()
  @MinLength(1)
  @MaxLength(4_000)
  question!: string;

  @ApiProperty({
    type: [ConversationMessageDto],
    description: "L'historique puis le dernier message de l'opérateur (question et données qu'il peut lire). La consigne système est ajoutée par le serveur.",
  })
  @ValidateNested({ each: true })
  @Type(() => ConversationMessageDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(LIMITS.messages)
  messages!: ConversationMessageDto[];

  @ApiPropertyOptional({ enum: LANGS, default: "fr", description: "Langue de la réponse." })
  @IsOptional()
  @IsIn(LANGS)
  lang?: (typeof LANGS)[number];

  @ApiPropertyOptional({ description: "Modèle préféré — retenu seulement pour un compte qui peut choisir (`assistant:update`) et s'il est installé." })
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.modelChars)
  model?: string;
}

/** Une tâche en un seul message (brouillon, synthèse, justification). */
export class AssistantPromptDto {
  @ApiProperty({ description: "Les faits et la demande ; la consigne système est ajoutée par le serveur.", maxLength: LIMITS.messageChars })
  @IsString()
  @MinLength(1)
  @MaxLength(LIMITS.messageChars)
  prompt!: string;
}

/** Brouillon d'incident : rédaction initiale ou reformulation. */
export class IncidentDraftRequestDto extends AssistantPromptDto {
  @ApiProperty({ enum: ["draft", "paraphrase"] })
  @IsIn(["draft", "paraphrase"])
  mode!: "draft" | "paraphrase";
}

/** Préchauffage du modèle : la langue de la session, pour mettre la bonne consigne en cache. */
export class WarmRequestDto {
  @ApiPropertyOptional({ enum: LANGS, default: "fr" })
  @IsOptional()
  @IsIn(LANGS)
  lang?: (typeof LANGS)[number];
}

/** Modification des réglages de la station (administrateur). */
export class UpdateAssistantSettingsDto {
  @ApiPropertyOptional({ description: "Modèle de la station ; vide = `LLM_MODEL`.", maxLength: SETTINGS_LIMITS.modelChars })
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.modelChars)
  model?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: SETTINGS_LIMITS.temperatureMax })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(SETTINGS_LIMITS.temperatureMax)
  temperature?: number;

  @ApiPropertyOptional({ description: "Consigne du Copilot ; vide = celle d'IRIS.", maxLength: SETTINGS_LIMITS.systemPromptChars })
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.systemPromptChars)
  systemPrompt?: string;
}
