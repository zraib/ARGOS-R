// ============================================================================
// IRIS — DTO HTTP des salles vocales (validation de surface et documentation)
//
// La forme fine (session lisible, description ou candidat de taille
// plausible) est vérifiée par le domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { VOICE_LIMITS } from "@/modules/voice/domain/room";

export class VoiceSessionDto {
  @ApiProperty({
    minLength: VOICE_LIMITS.sessionMin,
    maxLength: VOICE_LIMITS.sessionMax,
    pattern: "^[A-Za-z0-9_-]+$",
    description: "Identifiant tiré au sort par l'onglet à chaque entrée : les messages de mise en relation lui sont adressés.",
    example: "k3v9QmX2aP7r",
  })
  @IsString()
  @MaxLength(VOICE_LIMITS.sessionMax)
  session!: string;
}

export class VoiceJoinDto extends VoiceSessionDto {
  @ApiProperty({
    minLength: VOICE_LIMITS.sessionMin,
    maxLength: VOICE_LIMITS.sessionMax,
    pattern: "^[A-Za-z0-9_-]+$",
    description:
      "Identifiant de l'onglet, celui qu'il donne à l'ouverture de son flux temps réel. La place tient tant que ce flux " +
      "reste ouvert ; s'il tombe plus de 15 secondes, le participant sort de la salle.",
    example: "t8Hc2LwQ9zNe",
  })
  @IsString()
  @MaxLength(VOICE_LIMITS.sessionMax)
  tab!: string;
}

export class VoiceMuteDto extends VoiceSessionDto {
  @ApiProperty({ description: "Micro coupé (`true`) ou rouvert (`false`)." })
  @IsBoolean()
  muted!: boolean;
}

export class VoicePeerDto {
  @ApiProperty({ description: "Matricule du participant visé." })
  @IsString()
  @MaxLength(120)
  matricule!: string;

  @ApiProperty({ description: "Sa session dans la salle." })
  @IsString()
  @MaxLength(VOICE_LIMITS.sessionMax)
  session!: string;
}

export class VoiceSignalDto extends VoiceSessionDto {
  @ApiProperty({ type: VoicePeerDto })
  @ValidateNested()
  @Type(() => VoicePeerDto)
  to!: VoicePeerDto;

  @ApiPropertyOptional({
    description: "Description de session WebRTC : `{ type: \"offer\" | \"answer\", sdp }`. Une description OU un candidat.",
    type: "object",
    properties: { type: { type: "string", enum: ["offer", "answer"] }, sdp: { type: "string", maxLength: VOICE_LIMITS.sdp } },
  })
  @IsOptional()
  @IsObject()
  description?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: "Candidat réseau WebRTC : `{ candidate, sdpMid, sdpMLineIndex }`.",
    type: "object",
    properties: {
      candidate: { type: "string", maxLength: VOICE_LIMITS.candidate },
      sdpMid: { type: "string", nullable: true },
      sdpMLineIndex: { type: "integer", nullable: true },
    },
  })
  @IsOptional()
  @IsObject()
  candidate?: Record<string, unknown>;
}
