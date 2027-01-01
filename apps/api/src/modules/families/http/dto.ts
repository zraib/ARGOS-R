// ============================================================================
// IRIS — DTO HTTP des familles et des proches (validation de surface)
//
// Les règles fines (texte nettoyé, places libres, étapes permises) sont celles
// du domaine ; ici, la forme et les bornes.
// ============================================================================

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayUnique, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { ARRIVAL_LIMITS } from "@/modules/families/domain/arrivals";
import { DEPARTURES, FAMILY_LIMITS, FAMILY_NEEDS, type Departure, type FamilyNeed } from "@/modules/families/domain/households";
import { CALL_RESULTS, CLOSINGS, RELATIVE_LIMITS, type CallResult, type Closing } from "@/modules/families/domain/relatives";

export class ChangeHouseholdDto {
  @ApiPropertyOptional({ maxLength: FAMILY_LIMITS.headChars, description: "Nom du chef de famille" })
  @IsOptional() @IsString() @MaxLength(FAMILY_LIMITS.headChars * 2)
  head?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: FAMILY_LIMITS.people, description: "Nombre de personnes, chef de famille compris" })
  @IsOptional() @IsInt() @Min(1) @Max(FAMILY_LIMITS.people)
  people?: number;

  @ApiPropertyOptional({ enum: FAMILY_NEEDS, isArray: true, description: "Besoins particuliers" })
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(FAMILY_NEEDS, { each: true })
  needs?: FamilyNeed[];

  @ApiPropertyOptional({ maxLength: FAMILY_LIMITS.noteChars, description: "Remarque ; vide pour l'effacer" })
  @IsOptional() @IsString() @MaxLength(FAMILY_LIMITS.noteChars * 2)
  note?: string;
}

export class NewHouseholdDto {
  @ApiProperty({ maxLength: FAMILY_LIMITS.headChars, description: "Nom du chef de famille" })
  @IsString() @MinLength(1) @MaxLength(FAMILY_LIMITS.headChars * 2)
  head!: string;

  @ApiProperty({ minimum: 1, maximum: FAMILY_LIMITS.people, description: "Nombre de personnes, chef de famille compris" })
  @IsInt() @Min(1) @Max(FAMILY_LIMITS.people)
  people!: number;

  @ApiPropertyOptional({ enum: FAMILY_NEEDS, isArray: true, description: "Besoins particuliers" })
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(FAMILY_NEEDS, { each: true })
  needs?: FamilyNeed[];

  @ApiPropertyOptional({ maxLength: FAMILY_LIMITS.noteChars })
  @IsOptional() @IsString() @MaxLength(FAMILY_LIMITS.noteChars * 2)
  note?: string;

  @ApiPropertyOptional({ description: "true : la famille est déjà comptée parmi les hébergés, le nombre de l'abri ne bouge pas." })
  @IsOptional() @IsBoolean()
  alreadyCounted?: boolean;

  @ApiPropertyOptional({ example: "FA-0014", description: "Une famille annoncée par un autre abri (`announced`) : sa fiche de départ." })
  @IsOptional() @IsString() @MaxLength(20)
  fromId?: string;

  @ApiPropertyOptional({ example: "AR-001", description: "Une famille envoyée par le terrain (`expected`) : l'annonce." })
  @IsOptional() @IsString() @MaxLength(20)
  arrivalId?: string;
}

export class NewArrivalDto {
  @ApiProperty({ example: "AB-03", description: "L'abri qui les reçoit" })
  @IsString() @MinLength(1) @MaxLength(20)
  shelterId!: string;

  @ApiProperty({ example: "INC-2616" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;

  @ApiPropertyOptional({ example: "EV-8801", description: "La fiche de dommages du bâtiment qu'elles quittent" })
  @IsOptional() @IsString() @MaxLength(20)
  damageId?: string;

  @ApiProperty({ maxLength: ARRIVAL_LIMITS.placeChars, description: "D'où elles viennent, en clair" })
  @IsString() @MinLength(1) @MaxLength(ARRIVAL_LIMITS.placeChars * 2)
  from!: string;

  @ApiProperty({ minimum: 1, maximum: ARRIVAL_LIMITS.people })
  @IsInt() @Min(1) @Max(ARRIVAL_LIMITS.people)
  people!: number;
}

export class DepartureDto {
  @ApiProperty({ enum: DEPARTURES, description: "home : chez elle · relatives : chez des proches · shelter : un autre abri · hospital : un hôpital · other : ailleurs" })
  @IsIn(DEPARTURES)
  to!: Departure;

  @ApiPropertyOptional({ example: "AB-03", description: "L'abri qui la reçoit, pour `shelter`." })
  @IsOptional() @IsString() @MaxLength(20)
  shelterId?: string;

  @ApiPropertyOptional({ maxLength: FAMILY_LIMITS.noteChars, description: "Où, en clair ; exigé pour `hospital` et `other`." })
  @IsOptional() @IsString() @MaxLength(FAMILY_LIMITS.noteChars * 2)
  place?: string;
}

export class SoughtDto {
  @ApiProperty({ maxLength: RELATIVE_LIMITS.nameChars })
  @IsString() @MinLength(1) @MaxLength(RELATIVE_LIMITS.nameChars * 2)
  lastName!: string;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.nameChars })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.nameChars * 2)
  firstName?: string;

  @ApiPropertyOptional({ enum: ["m", "f"] })
  @IsOptional() @IsIn(["m", "f"])
  sex?: "m" | "f";

  @ApiPropertyOptional({ minimum: 0, maximum: 120 })
  @IsOptional() @IsInt() @Min(0) @Max(120)
  age?: number;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.textChars, description: "Où elle a été vue pour la dernière fois" })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.textChars * 2)
  lastSeen?: string;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.textChars, description: "Ce qui aide à la reconnaître" })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.textChars * 2)
  marks?: string;
}

export class CallerDto {
  @ApiProperty({ maxLength: RELATIVE_LIMITS.nameChars })
  @IsString() @MinLength(1) @MaxLength(RELATIVE_LIMITS.nameChars * 2)
  name!: string;

  @ApiProperty({ maxLength: RELATIVE_LIMITS.phoneChars, description: "Le numéro où rappeler la famille" })
  @IsString() @MinLength(1) @MaxLength(RELATIVE_LIMITS.phoneChars * 2)
  phone!: string;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.nameChars, description: "Lien avec la personne cherchée" })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.nameChars * 2)
  link?: string;
}

export class NewRelativeRequestDto {
  @ApiProperty({ example: "INC-2616", description: "L'opération, parmi `opensFor`" })
  @IsString() @MinLength(1) @MaxLength(40)
  incidentId!: string;

  @ApiProperty({ type: CallerDto })
  @IsDefined() @ValidateNested() @Type(() => CallerDto)
  caller!: CallerDto;

  @ApiProperty({ type: SoughtDto })
  @IsDefined() @ValidateNested() @Type(() => SoughtDto)
  sought!: SoughtDto;
}

export class ReviseRelativeRequestDto {
  @ApiPropertyOptional({ type: CallerDto })
  @IsOptional() @ValidateNested() @Type(() => CallerDto)
  caller?: CallerDto;

  @ApiPropertyOptional({ type: SoughtDto })
  @IsOptional() @ValidateNested() @Type(() => SoughtDto)
  sought?: SoughtDto;
}

export class TraceVerdictDto {
  @ApiProperty({ example: "victim:VIC-12", description: "La trace proposée (`hits[].key`)" })
  @IsString() @MinLength(1) @MaxLength(60)
  key!: string;

  @ApiProperty({ description: "true : c'est elle ; false : ce n'est pas elle, la trace ne revient plus." })
  @IsBoolean()
  same!: boolean;
}

export class FamilyCallDto {
  @ApiProperty({ enum: CALL_RESULTS, description: "reached : la famille a répondu · no_answer : sans réponse" })
  @IsIn(CALL_RESULTS)
  result!: CallResult;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.textChars, description: "Ce qui a été dit" })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.textChars * 2)
  note?: string;
}

export class CloseRelativeRequestDto {
  @ApiProperty({ enum: CLOSINGS, description: "found_by_family : la famille l'a retrouvée · withdrawn : elle renonce · mistake : inscrite par erreur" })
  @IsIn(CLOSINGS)
  how!: Closing;

  @ApiPropertyOptional({ maxLength: RELATIVE_LIMITS.textChars })
  @IsOptional() @IsString() @MaxLength(RELATIVE_LIMITS.textChars * 2)
  note?: string;
}
