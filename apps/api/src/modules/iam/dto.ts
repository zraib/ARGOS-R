import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ARMES, type Arme } from "@/shared/armes";
import { REGIONS_MA } from "@/modules/domain/provinces.data";
import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";
import { MODULE_FEATURES, ROLES, type Role } from "@/shared/permissions";

/**
 * Rattachement d'un compte : l'entité dont il répond, par nature de
 * responsabilité. Une propriété nommée par nature (plutôt qu'un objet libre)
 * pour que le contrat OpenAPI — et donc le client généré — soit typé.
 */
/** Une deuxième entité de la même nature, et le rôle qui la tient. */
export class SecondEntityDto {
  @ApiProperty({ enum: ROLES, example: "resp_shelter" })
  @IsIn(ROLES as unknown as string[])
  role!: Role;

  @ApiProperty({ example: "AB-02" })
  @IsString() @MaxLength(40)
  id!: string;
}

export class AssignmentsDto {
  // --- Rattachements NON-ENTITÉ (lot V-1) -----------------------------------
  // Tous les rôles ne répondent pas d'un établissement : le wali, la place
  // d'armes et le PC opérationnel répondent d'un territoire, la conduite
  // déployée d'une opération.

  @ApiPropertyOptional({
    example: "Casablanca-Settat",
    enum: REGIONS_MA,
    description: "Région administrative (Wali, Place d'Armes, PC opérationnel) — doit appartenir au référentiel des 12 régions. Un seul Wali et une seule Place d'Armes par région.",
  })
  @IsOptional() @IsIn(REGIONS_MA)
  region?: string;

  @ApiPropertyOptional({
    example: "INC-2607",
    description: "Incident de déploiement (PC tactique, PC FAR, resp. abri et équipement). UN SEUL à la fois.",
  })
  @IsOptional() @IsString()
  incident?: string;

  @ApiPropertyOptional({ example: "H4", description: "Hôpital militaire (Responsable Hôpital)" })
  @IsOptional() @IsString()
  hospital?: string;

  @ApiPropertyOptional({ example: "FH-1", description: "Hôpital de campagne (Responsable Hôpital de campagne)" })
  @IsOptional() @IsString()
  field_hospital?: string;

  @ApiPropertyOptional({ example: "U2", description: "Unité (Responsable Unité)" })
  @IsOptional() @IsString()
  unit?: string;

  @ApiPropertyOptional({ example: "AB-04", description: "Abri (Responsable Abri)" })
  @IsOptional() @IsString()
  shelter?: string;

  @ApiPropertyOptional({ example: "M1", description: "Site mortuaire : fixe pour un Responsable Morgue, mobile pour un Responsable Morgue mobile" })
  @IsOptional() @IsString()
  morgue?: string;

  @ApiPropertyOptional({ example: "U2", description: "Parc d'équipement (Responsable Équipement)" })
  @IsOptional() @IsString()
  equipment?: string;

  @ApiPropertyOptional({
    type: SecondEntityDto,
    description: "Une deuxième entité de la même nature : un second abri, ou une morgue mobile en plus d'une morgue fixe. Deux natures différentes ont chacune leur clé ci-dessus.",
  })
  @IsOptional() @ValidateNested() @Type(() => SecondEntityDto)
  second?: SecondEntityDto;
}

/** Corps de la demande de jeton de développement (mode dev uniquement). */
export class DevTokenDto {
  @ApiProperty({ example: "k.benjelloun" })
  @IsString()
  @MinLength(1)
  username!: string;

  @ApiProperty({ enum: ROLES, example: "superadmin" })
  @IsIn(ROLES as unknown as string[])
  role!: Role;
}

/** Connexion d'un compte géré (matricule + code temporaire ou mot de passe). */
export class LoginDto {
  @ApiProperty({ example: "n.fassi" })
  @IsString()
  @MinLength(1)
  matricule!: string;

  @ApiProperty({ example: "A7X2-K9D3" })
  @IsString()
  @MinLength(1)
  password!: string;
}

/** « Mot de passe oublié » — depuis l'écran de connexion, sans session. */
export class PasswordResetRequestDto {
  @ApiProperty({ example: "n.fassi", description: "Nom d'utilisateur du compte concerné" })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  matricule!: string;
}

/** Changement du mot de passe : au 1er login (code provisoire), puis depuis le profil. */
export class ChangePasswordDto {
  @ApiProperty({ minLength: 8, description: "Nouveau mot de passe — différent du code provisoire ou du mot de passe actuel" })
  @IsString()
  @MinLength(8)
  newPassword!: string;

  @ApiPropertyOptional({
    type: String,
    description: "Mot de passe actuel — exigé dès que le compte a déjà posé le sien ; inutile au 1er login, fait avec le code provisoire",
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  currentPassword?: string;
}

/** Mise à jour du profil par l'utilisateur (nom affiché, photo). */
export class UpdateProfileDto {
  @ApiPropertyOptional({ type: String, description: "Nom affiché" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  nom?: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: "Photo de profil (data URL) ; null pour retirer" })
  @IsOptional()
  @IsString()
  photo?: string | null;
}

/** Sélection du rôle actif (compte multi-rôles). */
export class SelectRoleDto {
  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES as unknown as string[])
  role!: Role;

  @ApiPropertyOptional({ example: "AB-02", description: "L'entité à tenir, pour un compte qui en tient deux" })
  @IsOptional() @IsString() @MaxLength(40)
  entity?: string;
}

/** Création d'un utilisateur. Les règles d'attribution sont appliquées côté serveur. */
export class CreateUserDto {
  @ApiProperty({ example: "a.saidi" })
  @IsString()
  @MinLength(1)
  matricule!: string;

  @ApiProperty({ example: "Saidi", description: "Nom de famille" })
  @IsString()
  @MinLength(1)
  nom!: string;

  @ApiPropertyOptional({ example: "Ahmed", description: "Prénom" })
  @IsOptional()
  @IsString()
  prenom?: string;

  @ApiPropertyOptional({ example: "+212600000000", description: "Téléphone de contact" })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: "Capitaine" })
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiPropertyOptional({ enum: ARMES, example: "genie", description: "Arme ou service : se lit avec le grade, devant le nom. Un compte civil n'en porte pas." })
  @IsOptional()
  @IsIn(ARMES)
  arme?: Arme;

  @ApiProperty({ enum: ROLES, isArray: true, example: ["pct_chef", "pct_operations"] })
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(ROLES as unknown as string[], { each: true })
  roles!: Role[];

  @ApiPropertyOptional({
    type: AssignmentsDto,
    description: "Entité affectée par nature de responsabilité (portée ABAC). Obligatoire pour tout rôle « resp_* ».",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AssignmentsDto)
  assignments?: AssignmentsDto;
}

/** Modification d'un utilisateur (champs optionnels). */
export class UpdateUserDto {
  @ApiPropertyOptional({ example: "a.saidi", description: "Nom d'utilisateur — Super Administrateur uniquement" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  matricule?: string;

  @ApiPropertyOptional({ example: "Saidi" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  nom?: string;

  @ApiPropertyOptional({ example: "Ahmed" })
  @IsOptional()
  @IsString()
  prenom?: string;

  @ApiPropertyOptional({ example: "+212600000000" })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: "Capitaine" })
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiPropertyOptional({ enum: [...ARMES, ""], example: "genie", description: "Arme ou service ; vide pour la retirer." })
  @IsOptional()
  @IsIn([...ARMES, ""])
  arme?: Arme | "";

  @ApiPropertyOptional({ enum: ROLES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(ROLES as unknown as string[], { each: true })
  roles?: Role[];

  @ApiPropertyOptional({ type: AssignmentsDto, description: "Entité affectée par nature de responsabilité (portée ABAC)." })
  @IsOptional()
  @ValidateNested()
  @Type(() => AssignmentsDto)
  assignments?: AssignmentsDto;
}

/** Activation forcée / suspension d'un compte. */
export class SetActiveDto {
  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}

/** Bascule d'une fonctionnalité pour un rôle. */
export class ToggleRoleFeatureDto {
  @ApiProperty({ enum: MODULE_FEATURES })
  @IsIn(MODULE_FEATURES as unknown as string[])
  feature!: string;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}
