// ============================================================================
// IRIS — DTO HTTP du tableau ORSEC (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, champs requis, identifiants gardés) sont
// celles du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { ORSEC_ECHELONS, ORSEC_LIMITS } from "@/modules/orsec/domain/orsec";

export class ActivationDto {
  @ApiProperty({ description: "true : déclencher le plan ; false : le lever." })
  @IsBoolean()
  active!: boolean;
}

export class PostDto {
  @ApiPropertyOptional({ description: "Identifiant d'une ligne existante ; absent pour une ligne nouvelle." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  id?: string;

  @ApiProperty({ maxLength: ORSEC_LIMITS.roleChars, description: "La fonction." })
  @IsString()
  @MaxLength(ORSEC_LIMITS.roleChars * 2)
  role!: string;

  @ApiProperty({ maxLength: ORSEC_LIMITS.nameChars, description: "Qui la tient." })
  @IsString()
  @MaxLength(ORSEC_LIMITS.nameChars * 2)
  name!: string;

  @ApiPropertyOptional({ enum: ORSEC_ECHELONS, description: "L'échelon de la chaîne de commandement ; absent pour une fonction hors chaîne, ignoré dans la permanence." })
  @IsOptional()
  @IsIn(ORSEC_ECHELONS)
  echelon?: string;
}

export class PostsDto {
  @ApiProperty({ type: [PostDto], maxItems: ORSEC_LIMITS.posts, description: "La liste complète, dans l'ordre d'affichage." })
  @IsArray()
  @ArrayMaxSize(ORSEC_LIMITS.posts)
  @ValidateNested({ each: true })
  @Type(() => PostDto)
  posts!: PostDto[];
}

export class DecisionDto {
  @ApiProperty({ minLength: ORSEC_LIMITS.decisionMinChars, maxLength: ORSEC_LIMITS.decisionChars, description: "La décision, telle qu'elle est consignée." })
  @IsString()
  @MaxLength(ORSEC_LIMITS.decisionChars * 2)
  text!: string;
}
