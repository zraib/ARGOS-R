// ============================================================================
// IRIS — DTO HTTP de l'assistant (validation de surface et documentation)
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsBoolean, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { LIMITS } from "@/modules/assistant/domain/tasks";
import { MAX_TURN_CHARS, MAX_TURNS_SENT } from "@/modules/assistant/application/copilot.service";
import { SETTINGS_LIMITS } from "@/modules/assistant/domain/settings";

const LANGS = ["fr", "en", "ar"] as const;

/**
 * Un message déjà échangé, renvoyé avec la question : la première couche y
 * cherche l'incident dont on parlait, et les deux derniers tours sont montrés
 * au modèle. Jamais de consigne système : le serveur la place lui-même.
 */
export class CopilotTurnDto {
  @ApiProperty({ enum: ["user", "assistant"] })
  @IsIn(["user", "assistant"])
  role!: "user" | "assistant";

  @ApiProperty({ maxLength: MAX_TURN_CHARS, description: `Texte du message (le poste n'en envoie que les ${MAX_TURN_CHARS} premiers caractères).` })
  @IsString()
  @MaxLength(MAX_TURN_CHARS)
  text!: string;

  @ApiPropertyOptional({ maxLength: 500, description: "Ce que la première couche avait lu pour cette réponse." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  layer1?: string;

  @ApiPropertyOptional({ description: "Refus de la garde : jamais rejoué au modèle." })
  @IsOptional()
  @IsBoolean()
  refused?: boolean;
}

/** Une question au Copilot. */
export class CopilotRequestDto {
  @ApiProperty({ description: "La question de l'opérateur.", maxLength: 4_000 })
  @IsString()
  @MinLength(1)
  @MaxLength(4_000)
  question!: string;

  @ApiPropertyOptional({
    type: [CopilotTurnDto],
    maxItems: MAX_TURNS_SENT,
    description: "Les derniers messages de la conversation, du plus ancien au plus récent. Les données ne sont PAS envoyées : le serveur lit celles du compte.",
  })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CopilotTurnDto)
  @ArrayMaxSize(MAX_TURNS_SENT)
  turns?: CopilotTurnDto[];

  @ApiPropertyOptional({ enum: LANGS, description: "Langue de la réponse du modèle (`fr` si absente)." })
  @IsOptional()
  @IsIn(LANGS)
  lang?: (typeof LANGS)[number];

  @ApiPropertyOptional({ description: "Modèle préféré — retenu seulement pour un compte qui peut choisir (`assistant:update`) et s'il est installé." })
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.modelChars)
  model?: string;

  @ApiPropertyOptional({ maxLength: 300, description: "Page ouverte sur le poste : une fiche d'incident (`/incidents/INC-…`) désigne l'incident de la question." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  path?: string;

  @ApiPropertyOptional({ description: "Incident sélectionné sur la carte du poste.", example: "INC-2616" })
  @IsOptional()
  @Matches(/^INC-\d{1,8}$/i)
  incidentId?: string;

  @ApiPropertyOptional({ maxLength: 64, description: "Fuseau IANA du poste (`Africa/Casablanca` si absent ou inconnu) : « aujourd'hui » et les heures se lisent à son heure.", example: "Africa/Casablanca" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;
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
