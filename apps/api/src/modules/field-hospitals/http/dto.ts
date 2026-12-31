// ============================================================================
// IRIS — DTO HTTP des hôpitaux de campagne (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, nom unique, occupation au plus égale à la
// capacité, repli d'un hôpital vide) sont celles du domaine ; ici, la forme
// et les bornes.
// ============================================================================
import { ApiProperty, ApiPropertyOptional, PickType } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { CARE_SPECIALTIES, type CareSpecialty } from "@/modules/field-hospitals/domain/care-specialties";
import { FIELD_KINDS, FIELD_LIMITS, FIELD_STATUSES, type FieldKind, type FieldStatus } from "@/modules/field-hospitals/domain/field-hospital";

// Les bornes de surface laissent passer les espaces que le domaine retire ;
// la longueur utile est vérifiée après nettoyage.
const loose = (n: number) => n * 2;

export class NewFieldHospitalDto {
  @ApiProperty({ maxLength: FIELD_LIMITS.nameChars, description: "Nom, unique dans la station (casse ignorée)." })
  @IsString()
  @MaxLength(loose(FIELD_LIMITS.nameChars))
  nom!: string;

  @ApiProperty({ minimum: 1, maximum: FIELD_LIMITS.maxBeds, description: "Capacité en lits." })
  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.maxBeds)
  cap!: number;

  @ApiProperty({ type: [Number], minItems: 2, maxItems: 2, description: "Position [longitude, latitude]." })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  ll!: [number, number];

  @ApiPropertyOptional({ enum: FIELD_KINDS, description: "Réseau ; celui de l'établissement de rattachement par défaut." })
  @IsOptional()
  @IsIn(FIELD_KINDS)
  kind?: FieldKind;

  @ApiPropertyOptional({ minimum: 0, maximum: FIELD_LIMITS.maxBeds, description: "Patients présents ; 0 par défaut, au plus la capacité." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(FIELD_LIMITS.maxBeds)
  occ?: number;

  @ApiPropertyOptional({ enum: ["op", "partial"], description: "État au déploiement ; `op` par défaut." })
  @IsOptional()
  @IsIn(FIELD_STATUSES)
  statut?: FieldStatus;

  @ApiPropertyOptional({ maxLength: FIELD_LIMITS.noteChars, description: "Observation libre." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(FIELD_LIMITS.noteChars))
  note?: string;

  @ApiPropertyOptional({ example: "s.moutaouakil", maxLength: 60, description: "Directeur désigné (ADR 0035) : matricule d'un compte de la plateforme ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  lead?: string;

  @ApiPropertyOptional({ enum: CARE_SPECIALTIES, isArray: true, description: "Spécialités de soins assurées, dans le référentiel des services d'un établissement." })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(CARE_SPECIALTIES.length)
  @IsIn(CARE_SPECIALTIES as unknown as string[], { each: true })
  specialties?: CareSpecialty[];

  @ApiPropertyOptional({ example: "INC-2616", maxLength: 40, description: "Opération servie (ADR 0049) : un incident en cours que le compte voit ; chaîne vide pour la retirer." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  incidentId?: string;
}

export class FieldHospitalChangeDto {
  @ApiPropertyOptional({ maxLength: FIELD_LIMITS.nameChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(FIELD_LIMITS.nameChars))
  nom?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: FIELD_LIMITS.maxBeds })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.maxBeds)
  cap?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: FIELD_LIMITS.maxBeds, description: "Déclaration d'occupation : datée et signée, même inchangée." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(FIELD_LIMITS.maxBeds)
  occ?: number;

  @ApiPropertyOptional({ enum: FIELD_STATUSES, description: "`closed` replie l'hôpital (vide seulement) ; `op` ou `partial` le rouvre." })
  @IsOptional()
  @IsIn(FIELD_STATUSES)
  statut?: FieldStatus;

  @ApiPropertyOptional({ type: [Number], minItems: 2, maxItems: 2, description: "Position [longitude, latitude]." })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ enum: FIELD_KINDS })
  @IsOptional()
  @IsIn(FIELD_KINDS)
  kind?: FieldKind;

  @ApiPropertyOptional({ maxLength: FIELD_LIMITS.noteChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(FIELD_LIMITS.noteChars))
  note?: string;

  @ApiPropertyOptional({ example: "s.moutaouakil", maxLength: 60, description: "Directeur désigné (ADR 0035) : matricule d'un compte de la plateforme ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  lead?: string;

  @ApiPropertyOptional({ enum: CARE_SPECIALTIES, isArray: true, description: "Spécialités de soins assurées, dans le référentiel des services d'un établissement." })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(CARE_SPECIALTIES.length)
  @IsIn(CARE_SPECIALTIES as unknown as string[], { each: true })
  specialties?: CareSpecialty[];

  @ApiPropertyOptional({ example: "INC-2616", maxLength: 40, description: "Opération servie (ADR 0049) : un incident en cours que le compte voit ; chaîne vide pour la retirer." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  incidentId?: string;
}

/** Ce que suit celui qui déploie sans tenir la fiche (ADR 0072). */
export class FieldDeploymentChangeDto extends PickType(FieldHospitalChangeDto, ["statut", "lead", "incidentId"] as const) {}
