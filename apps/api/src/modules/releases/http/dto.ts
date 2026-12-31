import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";
import { RELEASE_LIMITS, RELEASE_OUTLETS, type ReleaseOutlet } from "@/modules/releases/domain/releases";

export class EditReleaseDto {
  @ApiProperty({ maxLength: RELEASE_LIMITS.title })
  @IsString() @MinLength(1) @MaxLength(RELEASE_LIMITS.title)
  title!: string;

  @ApiProperty({ maxLength: RELEASE_LIMITS.text })
  @IsString() @MinLength(1) @MaxLength(RELEASE_LIMITS.text)
  text!: string;

  @ApiPropertyOptional({ description: "Faire lire par les militaires même si IRIS n'y trouve rien qui les concerne" })
  @IsOptional() @IsBoolean()
  askCheck?: boolean;

  @ApiPropertyOptional({ description: "Envoyer aussitôt : aux militaires si le texte en parle, sinon au Wali" })
  @IsOptional() @IsBoolean()
  send?: boolean;
}

export class NewReleaseDto extends EditReleaseDto {
  @ApiProperty({ example: "INC-2616" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;

  @ApiPropertyOptional({ description: "Le communiqué diffusé que celui-ci rectifie", example: "CP-0001" })
  @IsOptional() @IsString() @MaxLength(40)
  corrects?: string;
}

export class ReadReleaseDto {
  @ApiProperty({ description: "La version lue : on n'approuve pas un texte qui a changé entre-temps" })
  @IsInt() @Min(1)
  version!: number;
}

export class ReturnReleaseDto {
  @ApiProperty({ maxLength: RELEASE_LIMITS.note, description: "Ce qu'il faut changer" })
  @IsString() @MinLength(1) @MaxLength(RELEASE_LIMITS.note)
  note!: string;
}

export class IssueReleaseDto {
  @ApiProperty({ enum: RELEASE_OUTLETS, isArray: true, description: "Par où il est sorti : agence de presse, radio et télévision, site et réseaux sociaux, affichage et annonces locales" })
  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(RELEASE_OUTLETS, { each: true })
  outlets!: ReleaseOutlet[];
}

export class DropReleaseDto {
  @ApiPropertyOptional({ maxLength: RELEASE_LIMITS.note })
  @IsOptional() @IsString() @MaxLength(RELEASE_LIMITS.note)
  note?: string;
}
