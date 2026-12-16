// ============================================================================
// IRIS — DTO HTTP de la liste nominative et du parc de véhicules (validation de surface et documentation)
//
// Les règles fines (texte nettoyé, matricule et immatriculation uniques,
// unité de mutation existante) sont celles du domaine et du cas d'usage ;
// ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import {
  MEMBER_STATUSES,
  PERSON_CATEGORIES,
  ROSTER_LIMITS,
  VEHICLE_KINDS,
  VEHICLE_STATUSES,
  type MemberStatus,
  type PersonCategory,
  type VehicleKind,
  type VehicleStatus,
} from "@/modules/roster/domain/roster";

// Les bornes de surface laissent passer les espaces que le domaine retire ;
// la longueur utile est vérifiée après nettoyage.
const loose = (n: number) => n * 2;

export class NewMemberDto {
  @ApiProperty({ maxLength: ROSTER_LIMITS.idChars, description: "Matricule, unique dans la station (casse ignorée), mis en majuscules." })
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.idChars))
  matricule!: string;

  @ApiProperty({ maxLength: ROSTER_LIMITS.textChars, description: "Nom (initiale du prénom et nom)." })
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  nom!: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.gradeChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.gradeChars))
  grade?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  fonction?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars, description: "Spécialité." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  spec?: string;

  @ApiPropertyOptional({ enum: PERSON_CATEGORIES, description: "Catégorie (médecin, paramédical, sauveteur…) ; par défaut, la plus courante de l'entité." })
  @IsOptional()
  @IsIn(PERSON_CATEGORIES)
  category?: PersonCategory;

  @ApiPropertyOptional({ type: [String], maxItems: ROSTER_LIMITS.skills, description: "Compétences et qualifications, sans doublon (casse ignorée)." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ROSTER_LIMITS.skills * 2)
  @IsString({ each: true })
  @MaxLength(loose(ROSTER_LIMITS.skillChars), { each: true })
  skills?: string[];

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.phoneChars, description: "Téléphone ou poste." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.phoneChars))
  phone?: string;

  @ApiPropertyOptional({ enum: MEMBER_STATUSES, description: "Disponibilité ; `available` par défaut." })
  @IsOptional()
  @IsIn(MEMBER_STATUSES)
  status?: MemberStatus;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.noteChars, description: "Observation libre." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.noteChars))
  note?: string;
}

export class MemberChangeDto {
  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.idChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.idChars))
  matricule?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  nom?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.gradeChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.gradeChars))
  grade?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  fonction?: string;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  spec?: string;

  @ApiPropertyOptional({ enum: PERSON_CATEGORIES, description: "Catégorie (médecin, paramédical, sauveteur…) ; par défaut, la plus courante de l'entité." })
  @IsOptional()
  @IsIn(PERSON_CATEGORIES)
  category?: PersonCategory;

  @ApiPropertyOptional({ type: [String], maxItems: ROSTER_LIMITS.skills, description: "Compétences et qualifications, sans doublon (casse ignorée)." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ROSTER_LIMITS.skills * 2)
  @IsString({ each: true })
  @MaxLength(loose(ROSTER_LIMITS.skillChars), { each: true })
  skills?: string[];

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.phoneChars, description: "Téléphone ou poste." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.phoneChars))
  phone?: string;

  @ApiPropertyOptional({ enum: MEMBER_STATUSES })
  @IsOptional()
  @IsIn(MEMBER_STATUSES)
  status?: MemberStatus;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.noteChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.noteChars))
  note?: string;

  @ApiPropertyOptional({ maxLength: 40, description: "Mutation : l'entité de même nature (unité, hôpital, abri, site) où la personne passe." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  holderId?: string;
}

export class NewVehicleDto {
  @ApiProperty({ maxLength: ROSTER_LIMITS.idChars, description: "Immatriculation, unique dans la station (casse ignorée), mise en majuscules." })
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.idChars))
  plate!: string;

  @ApiProperty({ enum: VEHICLE_KINDS, description: "Catégorie : léger, transport, ambulance, véhicule médicalisé, engin, citerne, bus, embarcation, hélicoptère, autre." })
  @IsIn(VEHICLE_KINDS)
  kind!: VehicleKind;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars, description: "Modèle ou désignation." })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  model?: string;

  @ApiPropertyOptional({ enum: VEHICLE_STATUSES, description: "État ; `available` par défaut." })
  @IsOptional()
  @IsIn(VEHICLE_STATUSES)
  status?: VehicleStatus;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.noteChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.noteChars))
  note?: string;
}

export class VehicleChangeDto {
  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.idChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.idChars))
  plate?: string;

  @ApiPropertyOptional({ enum: VEHICLE_KINDS })
  @IsOptional()
  @IsIn(VEHICLE_KINDS)
  kind?: VehicleKind;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.textChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.textChars))
  model?: string;

  @ApiPropertyOptional({ enum: VEHICLE_STATUSES })
  @IsOptional()
  @IsIn(VEHICLE_STATUSES)
  status?: VehicleStatus;

  @ApiPropertyOptional({ maxLength: ROSTER_LIMITS.noteChars })
  @IsOptional()
  @IsString()
  @MaxLength(loose(ROSTER_LIMITS.noteChars))
  note?: string;

  @ApiPropertyOptional({ maxLength: 40, description: "Réaffectation : l'entité de même nature dont le parc reçoit le véhicule." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  holderId?: string;
}
