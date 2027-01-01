// ============================================================================
// IRIS — DTO HTTP du registre des plans (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, passages d'état permis, plan figé en
// vigueur) sont celles du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { PLAN_HAZARDS, type PlanHazard } from "@/modules/plans/domain/coverage";
import { INITIAL_STATUSES, PLAN_LIMITS, PLAN_OWNERS, PLAN_STATUSES, type PlanStatus } from "@/modules/plans/domain/plans";
import type { Role } from "@/shared/permissions";
import { REGIONS } from "@/shared/regions";

export class PlanActionDto {
  @ApiPropertyOptional({ description: "Référence d'une action déjà au plan (« A-3 ») ; absente pour une nouvelle." })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  id?: string;

  @ApiProperty({ maxLength: PLAN_LIMITS.actionChars, description: "Ce qu'il faut faire." })
  @IsString()
  @MaxLength(PLAN_LIMITS.actionChars * 2)
  text!: string;

  @ApiProperty({ enum: PLAN_OWNERS, description: "La fonction qui s'en charge." })
  @IsIn(PLAN_OWNERS)
  owner!: Role;

  @ApiProperty({ minimum: 0, maximum: PLAN_LIMITS.delayMinutes, description: "Minutes après le déclenchement ; 0 : tout de suite." })
  @IsInt()
  @Min(0)
  @Max(PLAN_LIMITS.delayMinutes)
  delay!: number;
}

export class PlanContentDto {
  @ApiProperty({ maxLength: PLAN_LIMITS.nameChars, description: "Nom du plan." })
  @IsString()
  @MaxLength(PLAN_LIMITS.nameChars * 2)
  name!: string;

  @ApiProperty({ enum: PLAN_HAZARDS, isArray: true, description: "Aléas couverts ; vide : un plan de soutien (évacuation, transport)." })
  @IsArray()
  @ArrayMaxSize(PLAN_HAZARDS.length)
  @IsIn(PLAN_HAZARDS, { each: true })
  hazards!: PlanHazard[];

  @ApiProperty({ description: "true : le plan vaut pour tout le pays." })
  @IsBoolean()
  national!: boolean;

  @ApiProperty({ enum: REGIONS, isArray: true, description: "Régions couvertes, une au moins si le plan n'est pas national." })
  @IsArray()
  @ArrayMaxSize(REGIONS.length)
  @IsIn(REGIONS, { each: true })
  regions!: string[];

  @ApiPropertyOptional({ maxLength: PLAN_LIMITS.placeChars, description: "Lieu visé, plus précis qu'une région (« Bassin de l'Ourika »)." })
  @IsOptional()
  @IsString()
  @MaxLength(PLAN_LIMITS.placeChars * 2)
  place?: string;

  @ApiProperty({ maxLength: PLAN_LIMITS.versionChars, description: "Version du document (« v4.2 »)." })
  @IsString()
  @MaxLength(PLAN_LIMITS.versionChars * 2)
  version!: string;

  @ApiPropertyOptional({ maxLength: PLAN_LIMITS.noteChars, description: "Note libre : objet, référence du document, service pilote." })
  @IsOptional()
  @IsString()
  @MaxLength(PLAN_LIMITS.noteChars * 2)
  note?: string;

  @ApiPropertyOptional({ description: "Jour où le plan doit avoir été revu (AAAA-MM-JJ)." })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  reviewBy?: string;

  @ApiProperty({ type: [PlanActionDto], description: "Ce que le plan fait faire ; une action au moins pour entrer en vigueur." })
  @IsArray()
  @ArrayMaxSize(PLAN_LIMITS.actions)
  @ValidateNested({ each: true })
  @Type(() => PlanActionDto)
  actions!: PlanActionDto[];
}

export class NewPlanDto extends PlanContentDto {
  @ApiPropertyOptional({ enum: INITIAL_STATUSES, description: "État de départ : brouillon (par défaut), en révision ou en vigueur." })
  @IsOptional()
  @IsIn(INITIAL_STATUSES)
  status?: PlanStatus;
}

export class PlanStatusDto {
  @ApiProperty({
    enum: PLAN_STATUSES,
    description: "Nouvel état. Passages permis : draft → review ; review → active | draft ; active → review | expired ; expired → draft.",
  })
  @IsIn(PLAN_STATUSES)
  status!: PlanStatus;
}

export class PlanActivationDto {
  @ApiProperty({ description: "true : déclencher le plan (en vigueur seulement) ; false : le lever." })
  @IsBoolean()
  active!: boolean;

  @ApiPropertyOptional({ description: "L'opération visée, au déclenchement ; absente : à titre préventif." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  incidentId?: string;
}

export class PlanActionDoneDto {
  @ApiProperty({ description: "true : l'action est faite ; false : elle avait été cochée par erreur." })
  @IsBoolean()
  done!: boolean;
}
