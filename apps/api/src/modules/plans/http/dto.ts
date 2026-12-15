// ============================================================================
// IRIS — DTO HTTP du registre des plans (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, passages d'état permis, plan figé en
// vigueur) sont celles du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { INITIAL_STATUSES, PLAN_LIMITS, PLAN_STATUSES, type PlanStatus } from "@/modules/plans/domain/plans";

export class PlanContentDto {
  @ApiProperty({ maxLength: PLAN_LIMITS.nameChars, description: "Nom du plan." })
  @IsString()
  @MaxLength(PLAN_LIMITS.nameChars * 2)
  name!: string;

  @ApiProperty({ maxLength: PLAN_LIMITS.typeChars, description: "Famille du plan (« Risque », « Spécialisé », « Contingence »…)." })
  @IsString()
  @MaxLength(PLAN_LIMITS.typeChars * 2)
  type!: string;

  @ApiProperty({ maxLength: PLAN_LIMITS.zoneChars, description: "Territoire couvert (région, province, « National »)." })
  @IsString()
  @MaxLength(PLAN_LIMITS.zoneChars * 2)
  zone!: string;

  @ApiProperty({ maxLength: PLAN_LIMITS.versionChars, description: "Version du document (« v4.2 »)." })
  @IsString()
  @MaxLength(PLAN_LIMITS.versionChars * 2)
  version!: string;

  @ApiPropertyOptional({ maxLength: PLAN_LIMITS.noteChars, description: "Note libre : objet, référence du document, service pilote." })
  @IsOptional()
  @IsString()
  @MaxLength(PLAN_LIMITS.noteChars * 2)
  note?: string;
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
}
