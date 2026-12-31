import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, Min } from "class-validator";
import { CHANNEL_NAME_MAX, MESSAGE_MAX, PRIVATE_MAX } from "@/modules/comms/domain/conversations";
import { FLASH_MAX } from "@/modules/comms/domain/flash";

export class PostMessageDto {
  @ApiProperty({ description: "Le texte ; vide s'il n'accompagne qu'un fichier." })
  @IsString()
  @MaxLength(MESSAGE_MAX)
  txt!: string;

  @ApiPropertyOptional({ description: "Un fichier déjà versé par ce compte (`POST /comms/attachments`)." })
  @IsOptional()
  @IsUUID()
  attachmentId?: string;
}

export class FlashDto {
  @ApiProperty({ description: "Le texte, lisible d'un coup d'œil.", maxLength: FLASH_MAX, example: "Réplique attendue. Tous les postes quittent les bâtiments." })
  @IsString()
  @Length(1, FLASH_MAX)
  txt!: string;
}

export class ReceiptDto {
  @ApiProperty({ enum: ["delivered", "read"], description: "Arrivé sur le poste, ou lu. Lire implique avoir reçu." })
  @IsIn(["delivered", "read"])
  state!: "delivered" | "read";

  @ApiProperty({ minimum: 0, description: "Le dernier message concerné ; les précédents le sont aussi." })
  @IsInt()
  @Min(0)
  upToId!: number;
}

export class CreatePrivateDto {
  @ApiProperty({ example: "Piste d'Aghbar", maxLength: CHANNEL_NAME_MAX })
  @IsString()
  @Length(1, CHANNEL_NAME_MAX)
  name!: string;

  @ApiProperty({ description: "Ouvert aux deux côtés, militaires et collaborateurs civils. Sinon il reste du côté de celui qui l'ouvre." })
  @IsBoolean()
  joint!: boolean;

  @ApiProperty({ type: [String], description: "Matricules invités. Chacun accepte ou décline.", example: ["y.sabri"] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(PRIVATE_MAX)
  @IsString({ each: true })
  invite!: string[];
}

export class InviteDto {
  @ApiProperty({ type: [String], example: ["d.rami"] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(PRIVATE_MAX)
  @IsString({ each: true })
  matricules!: string[];
}

export class AnswerInvitationDto {
  @ApiProperty({ description: "`true` : entrer dans le canal ; `false` : décliner." })
  @IsBoolean()
  accept!: boolean;
}

export class RenameChannelDto {
  @ApiProperty({ maxLength: CHANNEL_NAME_MAX })
  @IsString()
  @Length(1, CHANNEL_NAME_MAX)
  name!: string;
}
