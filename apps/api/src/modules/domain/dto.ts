import { UNIT_CAPABILITIES, type UnitCapability } from "@/shared/unit-capabilities";
import { UNIT_CORPS, type UnitCorps } from "@/shared/unit-corps";
import { MEANS_KINDS, SIDES, type MeansKind, type Side } from "@/shared/sides";
import { POST_KINDS, SITREP_KINDS, type SitrepKind } from "@/modules/domain/domain.types";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { SHELTER_BUILDINGS, SHELTER_KINDS } from "@/modules/domain/shelter.rules";
import { LAYOUT_LIMITS, SHELTER_PARTS, type ShelterPartType } from "@/modules/domain/shelter.layout";
import { SHELTER_NEEDS, type ShelterNeed } from "@/shared/shelter-needs";
import { REGIONS_MA } from "@/modules/domain/provinces.data";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

const SEV = ["high", "medium", "low"] as const;
const ST = ["open", "prog", "closed"] as const;
const DISPO = ["ready", "deployed", "standby"] as const;
/** Réseau et échelon d'un établissement de santé (pilote le symbole carte). */
const HOSP_KIND = ["mil", "mil_field", "civ", "civ_reg", "civ_univ", "civ_field"] as const;

/** Bilan humain d'un incident (compteurs). */
export class CasualtiesDto {
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) dead!: number;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) injured!: number;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) missing!: number;
  // L'assistant de déclaration envoie ces deux compteurs pour une épidémie ou un
  // incident NRBC. Ils manquaient ici : la validation stricte refusait alors
  // TOUTE la déclaration (400 « property infected should not exist »).
  @ApiPropertyOptional({ minimum: 0, description: "Épidémie : personnes infectées" })
  @IsOptional() @IsInt() @Min(0) infected?: number;
  @ApiPropertyOptional({ minimum: 0, description: "NRBC / industriel : personnes contaminées" })
  @IsOptional() @IsInt() @Min(0) contaminated?: number;
}

/** Pertes militaires d'une opération, comptées à part du bilan. */
export class MilitaryLossesDto {
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) dead!: number;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) injured!: number;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) missing!: number;
}

/** Premiers intervenants rattachés (identifiants d'unités / d'hôpitaux). */
export class RespondersDto {
  @ApiProperty({ type: [String], example: ["U2"] }) @IsArray() @IsString({ each: true }) units!: string[];
  @ApiProperty({ type: [String], example: ["H2"] }) @IsArray() @IsString({ each: true }) hospitals!: string[];
  @ApiPropertyOptional({ type: [String], example: ["M1"], description: "Sites mortuaires rattachés — dès qu'un décès est déclaré" })
  @IsOptional() @IsArray() @IsString({ each: true }) morgues?: string[];
}

/** Volet NRBC d'un incident (famille, substance du catalogue, ampleur, rejet). */
export class NrbcDto {
  @ApiProperty({ enum: ["N", "R", "B", "C"], description: "Famille de menace" })
  @IsIn(["N", "R", "B", "C"])
  family!: "N" | "R" | "B" | "C";

  @ApiPropertyOptional({ example: "chlorine", description: "Substance du catalogue /nrbc/substances (famille C)" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  substanceId?: string;

  @ApiPropertyOptional({ enum: ["small", "large"], description: "Ampleur ERG : petit (≤ 208 L) ou grand déversement" })
  @IsOptional()
  @IsIn(["small", "large"])
  spill?: "small" | "large";

  @ApiPropertyOptional({ enum: ["instant", "continuous"], description: "Mode de rejet ATP-45 : instantané ou continu" })
  @IsOptional()
  @IsIn(["instant", "continuous"])
  release?: "instant" | "continuous";
}

/** Corps de création d'un incident (déclaré depuis le wizard frontend). */
export class CreateIncidentDto {
  @ApiProperty({ example: "earthquake", description: "Identifiant d'un type du catalogue /incident-types (validé côté service)" })
  @IsString()
  @MinLength(1)
  type!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  titre!: string;

  @ApiProperty({
    enum: REGIONS_MA,
    description:
      "Région administrative — DOIT appartenir au référentiel des 12 régions. Sans cette contrainte, " +
      "« Oriental » et « L'Oriental » coexistaient et apparaissaient comme deux filtres distincts, " +
      "et un wali affecté à l'une ne voyait pas les incidents libellés de l'autre.",
  })
  @IsIn(REGIONS_MA)
  region!: string;

  @ApiProperty({ enum: SEV })
  @IsIn(SEV as unknown as string[])
  sev!: (typeof SEV)[number];

  @ApiPropertyOptional({ enum: ["mission"], description: "Une intervention ouverte par le COIA sans incident déclaré" })
  @IsOptional()
  @IsIn(["mission"])
  nature?: "mission";

  @ApiProperty({ enum: ST })
  @IsIn(ST as unknown as string[])
  st!: (typeof ST)[number];

  @ApiProperty()
  @IsNumber()
  x!: number;

  @ApiProperty()
  @IsNumber()
  y!: number;

  @ApiProperty({ type: [Number], description: "[lng, lat]" })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({}, { each: true })
  ll!: [number, number];

  @ApiPropertyOptional({
    description:
      "Description libre de la situation. L'assistant de création la collectait déjà sans jamais " +
      "l'envoyer : le récit de l'événement était perdu à l'enregistrement (corrigé au lot V-3).",
  })
  @IsOptional()
  @IsString()
  desc?: string;

  @ApiPropertyOptional({ description: "Adresse / lieu-dit (localisation fine)" })
  @IsOptional()
  @IsString()
  adresse?: string;

  @ApiPropertyOptional({ type: CasualtiesDto, description: "Bilan humain (décès, blessés, disparus)" })
  @IsOptional()
  @ValidateNested()
  @Type(() => CasualtiesDto)
  casualties?: CasualtiesDto;

  @ApiPropertyOptional({ type: RespondersDto, description: "Premiers intervenants (IDs d'unités et d'hôpitaux)" })
  @IsOptional()
  @ValidateNested()
  @Type(() => RespondersDto)
  responders?: RespondersDto;

  @ApiPropertyOptional({ type: NrbcDto, description: "Volet NRBC (incidents de type nrbc)" })
  @IsOptional()
  @ValidateNested()
  @Type(() => NrbcDto)
  nrbc?: NrbcDto;
}

/** Mise à jour partielle d'un incident (édition / archivage). */
export class UpdateIncidentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) titre?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) type?: string;
  // La contrainte du référentiel manquait ICI alors qu'elle était posée à la
  // création (V-1) : une MODIFICATION pouvait encore écrire « Oriental » et
  // soustraire l'incident au wali de « L'Oriental ». Fermer la porte d'entrée
  // sans fermer celle de service ne protège rien.
  @ApiPropertyOptional({ enum: REGIONS_MA }) @IsOptional() @IsIn(REGIONS_MA) region?: string;
  @ApiPropertyOptional({ description: "Description libre de la situation." })
  @IsOptional() @IsString() desc?: string;
  @ApiPropertyOptional({ type: MilitaryLossesDto, description: "Pertes militaires, comptées à part du bilan ; refusé à un compte civil" })
  @IsOptional() @ValidateNested() @Type(() => MilitaryLossesDto)
  militaryLosses?: MilitaryLossesDto;
  @ApiPropertyOptional({ enum: SEV }) @IsOptional() @IsIn(SEV as unknown as string[]) sev?: (typeof SEV)[number];
  @ApiPropertyOptional({ enum: ST }) @IsOptional() @IsIn(ST as unknown as string[]) st?: (typeof ST)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() adresse?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() archived?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() x?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() y?: number;
  @ApiPropertyOptional({ type: [Number], description: "[lng, lat]" })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];
  @ApiPropertyOptional({ type: CasualtiesDto })
  @IsOptional() @ValidateNested() @Type(() => CasualtiesDto)
  casualties?: CasualtiesDto;
  @ApiPropertyOptional({ type: RespondersDto })
  @IsOptional() @ValidateNested() @Type(() => RespondersDto)
  responders?: RespondersDto;
  @ApiPropertyOptional({ type: NrbcDto })
  @IsOptional() @ValidateNested() @Type(() => NrbcDto)
  nrbc?: NrbcDto;
}

/** Rattachement d'un sous-incident (aléa secondaire) à un incident. */
export class CreateSubIncidentDto {
  @ApiProperty({ example: "gas_leak", description: "Identifiant d'un sous-type (catalogue /sub-incident-types)" })
  @IsString()
  @MinLength(1)
  type!: string;

  @ApiProperty({ enum: SEV })
  @IsIn(SEV as unknown as string[])
  sev!: (typeof SEV)[number];

  @ApiPropertyOptional({ description: "Précision libre" })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ type: [Number], description: "[lng, lat] propre au sous-incident" })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ type: CasualtiesDto, description: "Bilan humain du sous-incident" })
  @IsOptional() @ValidateNested() @Type(() => CasualtiesDto)
  casualties?: CasualtiesDto;

  @ApiPropertyOptional({ type: RespondersDto, description: "Intervenants (IDs d'unités et d'hôpitaux)" })
  @IsOptional() @ValidateNested() @Type(() => RespondersDto)
  responders?: RespondersDto;
}

/** Libellés trilingues d'un type d'incident. */
export class IncidentTypeLabelsDto {
  @ApiProperty({ example: "Tempête de sable" }) @IsString() @MinLength(1) fr!: string;
  @ApiProperty({ example: "عاصفة رملية" }) @IsString() @MinLength(1) ar!: string;
  @ApiProperty({ example: "Sandstorm" }) @IsString() @MinLength(1) en!: string;
}

/** Enregistrement d'un nouveau type d'incident (catalogue paramétrable). */
export class RegisterIncidentTypeDto {
  @ApiProperty({ example: "sandstorm", description: "Identifiant (slug)" })
  @IsString()
  @MinLength(2)
  id!: string;

  @ApiProperty({ type: IncidentTypeLabelsDto })
  @ValidateNested()
  @Type(() => IncidentTypeLabelsDto)
  labels!: IncidentTypeLabelsDto;

  @ApiPropertyOptional({ description: "Tracé SVG 24×24 (icône en trait)" })
  @IsOptional()
  @IsString()
  icon?: string;
}

/** Publication d'un compte rendu de situation (SITREP). */
export class PublishSitrepDto {
  @ApiProperty({ enum: SITREP_KINDS })
  @IsIn(SITREP_KINDS)
  entityKind!: SitrepKind;

  @ApiProperty({ example: "H1" })
  @IsString() @MinLength(1) @MaxLength(40)
  entityId!: string;

  @ApiProperty({ enum: ["nominal", "strained", "overwhelmed"], description: "État général en un mot" })
  @IsIn(["nominal", "strained", "overwhelmed"])
  state!: "nominal" | "strained" | "overwhelmed";

  @ApiPropertyOptional({ description: "Besoins exprimés", maxLength: 400 })
  @IsOptional() @IsString() @MaxLength(400)
  needs?: string;

  @ApiPropertyOptional({ description: "Prochain point / action en cours", maxLength: 400 })
  @IsOptional() @IsString() @MaxLength(400)
  nextPoint?: string;
}

/** Changement du niveau d'alerte national. */
export class AlertLevelDto {
  @ApiProperty({ minimum: 1, maximum: 4, description: "1 routine · 2 vigilance · 3 vigilance renforcée · 4 urgence nationale" })
  @IsInt() @Min(1) @Max(4)
  level!: 1 | 2 | 3 | 4;

  @ApiProperty({ example: "Répliques attendues sur le Haut Atlas", description: "Pourquoi le niveau change : lu par tous, sous le niveau." })
  @IsString() @MinLength(3) @MaxLength(400)
  reason!: string;
}

// --- dispositif militaire et clôture (ADR 0042) --------------------------------

/** Une note ou un motif. Obligatoire quand la règle le demande (clôture proposée, renvoi, réouverture…). */
export class CommandNoteDto {
  @ApiPropertyOptional({ maxLength: 400 })
  @IsOptional() @IsString() @MaxLength(400)
  note?: string;
}

export class FarTeamDto {
  @ApiProperty({ description: "Matricule du chef du PC FAR" })
  @IsString() @MinLength(1) @MaxLength(80)
  chef!: string;
  @ApiPropertyOptional({ description: "Cellule planification et renseignement" })
  @IsOptional() @IsString() @MaxLength(80) planification?: string;
  @ApiPropertyOptional({ description: "Cellule opérations et synthèse" })
  @IsOptional() @IsString() @MaxLength(80) operations?: string;
  @ApiPropertyOptional({ description: "Cellule logistique" })
  @IsOptional() @IsString() @MaxLength(80) logistique?: string;
}

export class TacticalTeamDto {
  @ApiPropertyOptional({ maxLength: 80, description: "Zone d'action. Vide pour tout l'incident ; obligatoire pour un second PC tactique." })
  @IsOptional() @IsString() @MaxLength(80) zone?: string;
  @ApiProperty({ description: "Matricule du chef du PC tactique" })
  @IsString() @MinLength(1) @MaxLength(80)
  chef!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) securite?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) operations?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) logistique?: string;
}

export class ActivateCommandDto extends CommandNoteDto {
  @ApiPropertyOptional({ type: FarTeamDto, description: "Composer un PC FAR pour cet incident" })
  @IsOptional() @ValidateNested() @Type(() => FarTeamDto)
  far?: FarTeamDto;
  @ApiPropertyOptional({ example: "INC-2616", description: "Ou confier l'incident au PC FAR déjà activé pour celui-ci" })
  @IsOptional() @IsString() @MaxLength(40)
  leadId?: string;
  @ApiPropertyOptional({ type: TacticalTeamDto, description: "Installer le PC tactique en même temps" })
  @IsOptional() @ValidateNested() @Type(() => TacticalTeamDto)
  tactical?: TacticalTeamDto;
}

/** Renommage / changement de sujet d'un canal. */
export class UpdateChannelDto {
  @ApiPropertyOptional({ example: "coordination-nord" })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ example: "Coordination secteur nord" })
  @IsOptional() @IsString() @MaxLength(160)
  topic?: string;
}

/** Ajout de membres à un canal (matricules). */
export class ChannelMembersDto {
  @ApiProperty({ type: [String], example: ["i.benfares", "n.fassi"] })
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
  matricules!: string[];
}

/** Envoi d'un message dans un canal. */
/** Fiche d'une pièce jointe déjà versée — le contenu vit sur disque. */
export class MessageAttachmentDto {
  @ApiProperty() @IsString() @Length(1, 64) id!: string;
  @ApiProperty() @IsString() @Length(1, 160) name!: string;
  @ApiProperty() @IsString() @Length(1, 100) mime!: string;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) bytes!: number;
}

export class SendMessageDto {
  @ApiProperty({ example: "c1" })
  @IsString()
  @MinLength(1)
  channelId!: string;

  @ApiProperty()
  @IsString()
  // Le texte peut être VIDE quand une pièce jointe l'accompagne : envoyer une
  // photo sans légende est un geste ordinaire, et l'exiger ferait taper un
  // point pour rien. Le couple (texte vide, pièce absente) reste refusé.
  @MaxLength(4000)
  txt!: string;

  @ApiPropertyOptional({ type: MessageAttachmentDto, description: "Pièce jointe déjà versée via POST /comms/attachments." })
  @IsOptional()
  @ValidateNested()
  @Type(() => MessageAttachmentDto)
  attachment?: MessageAttachmentDto;
}

/** Accusé de réception ou de lecture, jusqu'à un identifiant de message. */
export class ReceiptDto {
  @ApiProperty({ enum: ["delivered", "read"], description: "« remis » ou « lu » — lire implique avoir reçu." })
  @IsIn(["delivered", "read"])
  state!: "delivered" | "read";

  @ApiProperty({ minimum: 0, description: "Identifiant du dernier message concerné ; les précédents le sont aussi." })
  @IsInt()
  @Min(0)
  upToId!: number;
}

/** Création d'un groupe de canaux. */
export class CreateCategoryDto {
  @ApiProperty({ example: "COORDINATION CIVILE" })
  @IsString()
  @MinLength(1)
  name!: string;
}

/** Création d'un canal texte dans un groupe. */
export class CreateChannelDto {
  @ApiProperty({ example: "g1" })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiProperty({ example: "point-logistique" })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional({
    type: [String],
    example: ["i.benfares", "n.fassi"],
    description: "Membres convoqués à la création. Liste fournie → canal RESTREINT à ces comptes ; absente ou vide → canal ouvert.",
  })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
  matricules?: string[];

  @ApiPropertyOptional({
    enum: ["text", "voice"],
    description: "Canal texte (par défaut, si absent) ou salle vocale. Une salle vocale garde le nom donné ; un canal texte se nomme à la Discord.",
  })
  @IsOptional() @IsIn(["text", "voice"])
  kind?: "text" | "voice";
}

/** Création d'une unité (position en coordonnées SVG + géographiques). */
export class CreateUnitDto {
  @ApiProperty({ example: "6e Bataillon Médical" })
  @IsString()
  @MinLength(1)
  nom!: string;

  @ApiProperty({ example: "Tanger" })
  @IsString()
  @MinLength(1)
  ville!: string;

  @ApiPropertyOptional({
    example: "Col. A. Senhaji",
    description: "Facultatif : le commandant est le compte « responsable d'unité » affecté à l'unité, pas un texte saisi ici.",
  })
  @IsOptional() @IsString() @MaxLength(80)
  cmdt?: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  eff!: number;

  @ApiProperty({ enum: DISPO })
  @IsIn(DISPO as unknown as string[])
  dispo!: (typeof DISPO)[number];

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  readiness!: number;

  @ApiPropertyOptional({ enum: UNIT_CAPABILITIES, isArray: true, description: "Ce que l'unité sait faire — comparé à ce que l'incident demande" })
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(UNIT_CAPABILITIES, { each: true })
  capabilities?: UnitCapability[];

  @ApiPropertyOptional({ enum: UNIT_CORPS, description: "Corps d'appartenance : far (Forces Armées Royales), gr (Gendarmerie Royale), dgsn (Sûreté nationale), pc (Protection Civile), fa (Forces auxiliaires)" })
  @IsOptional() @IsIn(UNIT_CORPS as unknown as string[])
  corps?: UnitCorps;

  @ApiProperty()
  @IsNumber()
  x!: number;

  @ApiProperty()
  @IsNumber()
  y!: number;

  @ApiProperty({ type: [Number], description: "[lng, lat]" })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({}, { each: true })
  ll!: [number, number];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Responsable désigné (ADR 0035) : matricule d'un compte de la plateforme. Vide : personne (on le désigne plus tard)." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Création d'un établissement de santé (réseau militaire ou civil). */
export class CreateHospitalDto {
  @ApiProperty({ example: "Hôpital Militaire de Tanger" })
  @IsString()
  @MinLength(1)
  nom!: string;

  @ApiProperty({ example: "Tanger" })
  @IsString()
  @MinLength(1)
  ville!: string;

  @ApiPropertyOptional({ enum: HOSP_KIND, default: "mil", description: "Réseau et échelon — détermine le symbole cartographique" })
  @IsOptional()
  @IsIn(HOSP_KIND)
  kind?: (typeof HOSP_KIND)[number];

  @ApiPropertyOptional({ example: "Hôpital militaire général", description: "Libellé de l'échelon" })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ example: "Tanger-Tétouan-Al Hoceïma" })
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional({ example: "Tanger-Assilah" })
  @IsOptional()
  @IsString()
  province?: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  lits!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  rea!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  staff!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  amb!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  heli!: number;

  @ApiProperty()
  @IsNumber()
  x!: number;

  @ApiProperty()
  @IsNumber()
  y!: number;

  @ApiProperty({ type: [Number], description: "[lng, lat]" })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsNumber({}, { each: true })
  ll!: [number, number];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Responsable désigné (ADR 0035) : matricule d'un compte de la plateforme. Vide : personne (on le désigne plus tard)." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Autorité notifiée (SMS + e-mail) lors d'un séisme national ≥ seuil. */
export class AuthorityContactDto {
  @ApiProperty({ example: "Centre de Veille et de Coordination" })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: "+212600000000" })
  @IsString()
  @MinLength(6)
  phone!: string;

  @ApiProperty({ example: "cvc@interieur.gov.ma" })
  @IsString()
  @MinLength(3)
  email!: string;
}

/** Corps de mise à jour de la configuration des alertes sismiques. */
export class UpdateSeismicAlertConfigDto {
  @ApiProperty({ minimum: 1, maximum: 9, description: "Seuil national (SMS + e-mail aux autorités)" })
  @IsNumber()
  @Min(1)
  @Max(9)
  maMinMag!: number;

  @ApiProperty({ minimum: 1, maximum: 9, description: "Seuil mondial (notification dans l'app uniquement)" })
  @IsNumber()
  @Min(1)
  @Max(9)
  globalMinMag!: number;

  @ApiProperty({ type: [AuthorityContactDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AuthorityContactDto)
  contacts!: AuthorityContactDto[];
}

/**
 * Mise à jour d'un établissement par son responsable.
 * Champs opérationnels uniquement : le responsable pilote la capacité et les
 * moyens de SON établissement, pas son identité ni sa position sur la carte
 * (réservées à l'administration du réseau).
 */
export class UpdateHospitalDto {
  @ApiPropertyOptional({ minimum: 1, description: "Lits armés" })
  @IsOptional() @IsInt() @Min(1)
  lits?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Lits occupés" })
  @IsOptional() @IsInt() @Min(0)
  occ?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Lits de réanimation" })
  @IsOptional() @IsInt() @Min(0)
  rea?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Lits de réanimation occupés" })
  @IsOptional() @IsInt() @Min(0)
  reaOcc?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Effectif médical" })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Ambulances" })
  @IsOptional() @IsInt() @Min(0)
  amb?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Hélicoptères sanitaires" })
  @IsOptional() @IsInt() @Min(0)
  heli?: number;

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Désigne le responsable (ADR 0035) : matricule d'un compte ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Statuts d'un service de soins. */
export const WARD_STATUSES = ["open", "saturated", "closed"] as const;

/** Ouverture d'un service de soins dans un établissement. */
export class CreateWardDto {
  @ApiProperty({ example: "Réanimation polyvalente" })
  @IsString() @MinLength(1) @MaxLength(120)
  nom!: string;

  @ApiProperty({ minimum: 0, description: "Lits armés du service" })
  @IsInt() @Min(0)
  lits!: number;

  @ApiProperty({ minimum: 0, description: "Lits occupés" })
  @IsInt() @Min(0)
  occ!: number;

  @ApiProperty({ enum: WARD_STATUSES, example: "open" })
  @IsIn(WARD_STATUSES as unknown as string[])
  statut!: (typeof WARD_STATUSES)[number];

  @ApiPropertyOptional({ example: "Pr. A. Benkirane", description: "Médecin-chef" })
  @IsOptional() @IsString()
  chef?: string;
}

/** Mise à jour d'un service de soins (champs optionnels). */
export class UpdateWardDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120)
  nom?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsInt() @Min(0)
  lits?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsInt() @Min(0)
  occ?: number;

  @ApiPropertyOptional({ enum: WARD_STATUSES })
  @IsOptional() @IsIn(WARD_STATUSES as unknown as string[])
  statut?: (typeof WARD_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  chef?: string;
}

/** Mise à jour d'une unité par son responsable (champs opérationnels). */
export class UpdateUnitDto {
  @ApiPropertyOptional({ description: "Commandant de l'unité" })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120)
  cmdt?: string;

  @ApiPropertyOptional({ minimum: 0, description: "Effectif" })
  @IsOptional() @IsInt() @Min(0)
  eff?: number;

  @ApiPropertyOptional({ enum: ["ready", "deployed", "standby"], description: "Posture" })
  @IsOptional() @IsIn(["ready", "deployed", "standby"])
  dispo?: "ready" | "deployed" | "standby";

  @ApiPropertyOptional({ minimum: 0, maximum: 100, description: "Taux de préparation (%)" })
  @IsOptional() @IsInt() @Min(0) @Max(100)
  readiness?: number;

  @ApiPropertyOptional({ enum: UNIT_CAPABILITIES, isArray: true, description: "Ce que l'unité sait faire — comparé à ce que l'incident demande" })
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(UNIT_CAPABILITIES, { each: true })
  capabilities?: UnitCapability[];

  @ApiPropertyOptional({ enum: UNIT_CORPS, description: "Corps d'appartenance : far (Forces Armées Royales), gr (Gendarmerie Royale), dgsn (Sûreté nationale), pc (Protection Civile), fa (Forces auxiliaires)" })
  @IsOptional() @IsIn(UNIT_CORPS as unknown as string[])
  corps?: UnitCorps;

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Désigne le responsable (ADR 0035) : matricule d'un compte ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Niveaux d'approvisionnement d'un abri. */
export const SUPPLY_LEVELS = ["ok", "low", "critical"] as const;

/** Mise à jour d'un abri par son responsable. */
/**
 * Ouverture d'un abri (lot OPSnet).
 *
 * La CAPACITÉ est obligatoire et les occupants partent de zéro : un abri qu'on
 * ouvre est vide, et une capacité absente ferait afficher une saturation à
 * 0 % qui se lirait comme « de la place », alors qu'on ne saurait rien.
 */
/** Un composant posé sur le plan d'un abri. Les bornes propres à chaque composant sont dans `shelter.layout.ts`. */
export class ShelterPartDto {
  @ApiProperty({ example: "p1", maxLength: 12, description: "Repère du composant dans ce plan" }) @IsString() @Length(1, 12) id!: string;
  @ApiProperty({ enum: SHELTER_PARTS, description: "tents : bloc de tentes ; wing : salles sur galerie ; dorm : chambres sur couloir ; hall : grande salle ; water : point d'eau ; toilets : latrines ; mast : mât d'éclairage…" })
  @IsIn(SHELTER_PARTS as unknown as string[])
  type!: ShelterPartType;
  @ApiProperty({ description: "Mètres vers l'est depuis le centre du terrain" }) @IsNumber() x!: number;
  @ApiProperty({ description: "Mètres vers le sud depuis le centre du terrain" }) @IsNumber() z!: number;
  @ApiProperty({ description: "Rotation en degrés, par pas de 15 (0 : façade au sud)" }) @IsInt() rot!: number;
  @ApiPropertyOptional({ description: "Tentes du bloc, cabines, véhicules" }) @IsOptional() @IsInt() count?: number;
  @ApiPropertyOptional({ description: "Bloc de tentes : personnes par tente" }) @IsOptional() @IsInt() perTent?: number;
  @ApiPropertyOptional({ description: "Bloc de tentes : 1 rangée, ou 2 face à face" }) @IsOptional() @IsInt() rows?: number;
  @ApiPropertyOptional({ description: "Bâtiment : salles par niveau" }) @IsOptional() @IsInt() rooms?: number;
  @ApiPropertyOptional({ description: "Bâtiment : niveaux" }) @IsOptional() @IsInt() levels?: number;
  @ApiPropertyOptional({ description: "Bâtiment, grande salle : places" }) @IsOptional() @IsInt() beds?: number;
  @ApiPropertyOptional({ description: "Point d'eau : réservoirs" }) @IsOptional() @IsInt() tanks?: number;
  @ApiPropertyOptional({ description: "Point d'eau : volume d'un réservoir, 5 ou 45 m³" }) @IsOptional() @IsInt() tankM3?: number;
  @ApiPropertyOptional({ description: "Point d'eau : robinets" }) @IsOptional() @IsInt() taps?: number;
  @ApiPropertyOptional({ description: "Voie : longueur, en mètres" }) @IsOptional() @IsNumber() w?: number;
  @ApiPropertyOptional({ description: "Voie : largeur, en mètres" }) @IsOptional() @IsNumber() d?: number;
}

/** Le plan composé d'un abri (ADR 0054). */
export class ShelterLayoutDto {
  @ApiProperty({ description: "Terrain clos, d'est en ouest (m)" }) @IsNumber() w!: number;
  @ApiProperty({ description: "Terrain clos, du nord au sud (m)" }) @IsNumber() d!: number;
  @ApiProperty({ description: "Portail, sur le côté sud : mètres vers l'est depuis le milieu" }) @IsNumber() gateX!: number;
  @ApiProperty({ type: [ShelterPartDto] })
  @IsArray() @ArrayMaxSize(LAYOUT_LIMITS.parts) @ValidateNested({ each: true }) @Type(() => ShelterPartDto)
  parts!: ShelterPartDto[];
}

export class SaveShelterLayoutDto extends ShelterLayoutDto {
  @ApiPropertyOptional({ description: "La date (`at`) du plan dont on est parti, vide s'il n'y en avait pas. Le serveur refuse (409) si quelqu'un l'a changé entre-temps." })
  @IsOptional() @IsString() @MaxLength(40)
  basedOn?: string;
}

export class CreateShelterDto {
  @ApiProperty({ description: "Nom de l'abri", example: "Complexe sportif Amizmiz" })
  @IsString() @Length(2, 80)
  nom!: string;

  @ApiProperty({ description: "Commune d'implantation", example: "Amizmiz" })
  @IsString() @Length(2, 60)
  ville!: string;

  @ApiProperty({ enum: SHELTER_KINDS, description: "Typologie : camp de tentes (capacité déduite), bâtiment en dur (capacité saisie) ou hybride (places du bâtiment + tentes, capacité déduite)." })
  @IsIn(SHELTER_KINDS as unknown as string[])
  kind!: (typeof SHELTER_KINDS)[number];

  @ApiPropertyOptional({ enum: SHELTER_BUILDINGS, description: "En dur ou hybride : nature du bâtiment — abri dédié, école, collège, lycée, autre établissement." })
  @IsOptional() @IsIn(SHELTER_BUILDINGS as unknown as string[])
  building?: (typeof SHELTER_BUILDINGS)[number];

  @ApiPropertyOptional({ enum: SIDES, description: "Tenu par un militaire (military) ou par un civil (civil). Un abri militaire ne se voit d'un compte civil que si le PC FAR le partage." })
  @IsOptional() @IsIn(SIDES as unknown as string[])
  side?: Side;

  @ApiPropertyOptional({ minimum: 1, description: "Tentes : nombre de tentes." })
  @IsOptional() @IsInt() @Min(1)
  tents?: number;

  @ApiPropertyOptional({ minimum: 1, description: "Tentes : personnes par tente (défaut 6, standard Sphère)." })
  @IsOptional() @IsInt() @Min(1)
  perTent?: number;

  @ApiPropertyOptional({ minimum: 1, description: "Hybride : places dans le bâtiment ; les tentes s'y ajoutent." })
  @IsOptional() @IsInt() @Min(1)
  hardCapacity?: number;

  @ApiPropertyOptional({ minimum: 1, description: "En dur : capacité d'accueil, en personnes. Ignorée pour un camp de tentes ou un abri hybride (déduite)." })
  @IsOptional() @IsInt() @Min(1)
  capacity?: number;

  @ApiPropertyOptional({ type: ShelterLayoutDto, description: "Plan composé (ADR 0054). Présent, il fait foi : type, tentes et capacité en sont déduits." })
  @IsOptional() @ValidateNested() @Type(() => ShelterLayoutDto)
  layout?: ShelterLayoutDto;

  @ApiPropertyOptional({ enum: REGIONS_MA, description: "Région d'implantation (référentiel)." })
  @IsOptional() @IsIn(REGIONS_MA)
  region?: string;

  @ApiPropertyOptional({ description: "Province d'implantation (référentiel)." })
  @IsOptional() @IsString() @Length(1, 60)
  province?: string;

  @ApiPropertyOptional({ type: [Number], description: "Position [lng, lat]." })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ minimum: 0, description: "Personnes déjà hébergées (défaut 0)" })
  @IsOptional() @IsInt() @Min(0)
  occupants?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Encadrement affecté" })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;

  @ApiPropertyOptional({ enum: SUPPLY_LEVELS, description: "Niveau d'approvisionnement à l'ouverture" })
  @IsOptional() @IsIn(SUPPLY_LEVELS as unknown as string[])
  supplies?: (typeof SUPPLY_LEVELS)[number];

  @ApiPropertyOptional({ description: "Besoins exprimés", example: "Couvertures, eau" })
  @IsOptional() @IsString() @Length(0, 200)
  needs?: string;

  @ApiPropertyOptional({ enum: SHELTER_NEEDS, isArray: true, description: "Besoins choisis dans la liste (ADR 0035) ; `needs` garde ce que la liste ne dit pas." })
  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(SHELTER_NEEDS.length) @IsIn(SHELTER_NEEDS as unknown as string[], { each: true })
  needItems?: ShelterNeed[];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Responsable désigné (ADR 0035) : matricule d'un compte de la plateforme. Vide : personne (on le désigne plus tard)." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;

  @ApiPropertyOptional({ example: "INC-2607", maxLength: 40, description: "Incident dont l'abri accueille les sinistrés (ADR 0036) — un incident que le compte voit. Absent : abri hors opération." })
  @IsOptional() @IsString() @MaxLength(40)
  incidentId?: string;
}

export class UpdateShelterDto {
  @ApiPropertyOptional({ enum: SIDES, description: "Tenu par un militaire (military) ou par un civil (civil). Un abri militaire ne se voit d'un compte civil que si le PC FAR le partage." })
  @IsOptional() @IsIn(SIDES as unknown as string[])
  side?: Side;

  @ApiPropertyOptional({ enum: SHELTER_KINDS, description: "Change la typologie : une école qui reçoit des tentes devient hybride. La capacité est recalculée." })
  @IsOptional() @IsIn(SHELTER_KINDS as unknown as string[])
  kind?: (typeof SHELTER_KINDS)[number];

  @ApiPropertyOptional({ enum: SHELTER_BUILDINGS, description: "En dur ou hybride : nature du bâtiment." })
  @IsOptional() @IsIn(SHELTER_BUILDINGS as unknown as string[])
  building?: (typeof SHELTER_BUILDINGS)[number];

  @ApiPropertyOptional({ minimum: 1, description: "Hybride : places dans le bâtiment — la capacité est recalculée." })
  @IsOptional() @IsInt() @Min(1)
  hardCapacity?: number;

  @ApiPropertyOptional({ minimum: 1, description: "Tentes : nombre de tentes — la capacité est recalculée." })
  @IsOptional() @IsInt() @Min(1)
  tents?: number;

  @ApiPropertyOptional({ minimum: 1, description: "Tentes : personnes par tente — la capacité est recalculée." })
  @IsOptional() @IsInt() @Min(1)
  perTent?: number;

  @ApiPropertyOptional({ minimum: 0, description: "En dur : capacité d'accueil. Déduite des tentes ou du plan composé pour les autres." })
  @IsOptional() @IsInt() @Min(0)
  capacity?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Personnes hébergées" })
  @IsOptional() @IsInt() @Min(0)
  occupants?: number;

  @ApiPropertyOptional({ minimum: 0, description: "Encadrement" })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;

  @ApiPropertyOptional({ enum: SUPPLY_LEVELS, description: "Niveau d'approvisionnement" })
  @IsOptional() @IsIn(SUPPLY_LEVELS as unknown as string[])
  supplies?: (typeof SUPPLY_LEVELS)[number];

  @ApiPropertyOptional({ description: "Besoins exprimés" })
  @IsOptional() @IsString() @MaxLength(200)
  needs?: string;

  @ApiPropertyOptional({ minimum: 0 }) @IsOptional() @IsInt() @Min(0)
  adults?: number;

  @ApiPropertyOptional({ minimum: 0 }) @IsOptional() @IsInt() @Min(0)
  children?: number;

  @ApiPropertyOptional({ minimum: 0 }) @IsOptional() @IsInt() @Min(0)
  elderly?: number;

  @ApiPropertyOptional({ enum: SHELTER_NEEDS, isArray: true, description: "Besoins choisis dans la liste (ADR 0035) ; `needs` garde ce que la liste ne dit pas." })
  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(SHELTER_NEEDS.length) @IsIn(SHELTER_NEEDS as unknown as string[], { each: true })
  needItems?: ShelterNeed[];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Désigne le responsable (ADR 0035) : matricule d'un compte ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;

  @ApiPropertyOptional({ example: "INC-2607", maxLength: 40, description: "Rattache l'abri à l'incident dont il accueille les sinistrés (ADR 0036) — un incident que le compte voit ; chaîne vide pour le détacher." })
  @IsOptional() @IsString() @MaxLength(40)
  incidentId?: string;
}

// --- Morgue / registre DVI --------------------------------------------------

export const MORGUE_STATUSES = ["op", "partial", "closed"] as const;
export const MORGUE_TYPE_VALUES = ["field", "temporary", "hospital", "truck"] as const;
export const ID_METHOD_VALUES = ["dna", "fingerprint", "dental", "body_mark"] as const;
export const VICTIM_KIND_VALUES = ["dead", "injured", "missing"] as const;

export const ID_AUTHORITY_VALUES = ["prosecutor", "forensic_police"] as const;
export const DVI_STATUS_VALUES = ["unidentified", "in_progress", "identified", "released"] as const;
export const DVI_SAMPLE_VALUES = ["dna", "dental", "fingerprint"] as const;
export const DVI_SEX_VALUES = ["m", "f", "unknown"] as const;

/** Les champs d'identité partagés par le terrain, l'hôpital et la morgue. */
export class IdentityDto {
  @ApiPropertyOptional({ maxLength: 80 }) @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @ApiPropertyOptional({ maxLength: 80 }) @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @ApiPropertyOptional({ description: "Carte nationale d'identité, si elle existe", maxLength: 20 }) @IsOptional() @IsString() @MaxLength(20) cni?: string;
  @ApiPropertyOptional({ enum: DVI_SEX_VALUES }) @IsOptional() @IsIn(DVI_SEX_VALUES as unknown as string[]) sex?: (typeof DVI_SEX_VALUES)[number];
  @ApiPropertyOptional({ minimum: 0, maximum: 130, description: "Âge en années, si connu" }) @IsOptional() @IsInt() @Min(0) @Max(130) age?: number;
  @ApiPropertyOptional({ description: "Heure du décès (ISO 8601), si connue" }) @IsOptional() @IsString() deathAt?: string;
}

/** Mise à jour d'un site mortuaire par son responsable (« plein » ne se saisit pas : il se constate). */
export class UpdateMorgueDto {
  @ApiPropertyOptional({ enum: SIDES, description: "Tenu par un militaire (military) ou par un civil (civil) ; absent : le côté de l'établissement de rattachement. Un site militaire ne se voit d'un compte civil que si le PC FAR le partage." })
  @IsOptional() @IsIn(SIDES as unknown as string[])
  side?: Side;

  @ApiPropertyOptional({ maxLength: 120 }) @IsOptional() @IsString() @MinLength(2) @MaxLength(120) nom?: string;
  @ApiPropertyOptional({ enum: MORGUE_TYPE_VALUES }) @IsOptional() @IsIn(MORGUE_TYPE_VALUES as unknown as string[]) type?: (typeof MORGUE_TYPE_VALUES)[number];
  @ApiPropertyOptional({ minimum: 0, description: "Emplacements réfrigérés" })
  @IsOptional() @IsInt() @Min(0)
  capacity?: number;
  @ApiPropertyOptional({ minimum: 0, description: "Effectif du site" })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;
  @ApiPropertyOptional({ enum: MORGUE_STATUSES })
  @IsOptional() @IsIn(MORGUE_STATUSES as unknown as string[])
  statut?: (typeof MORGUE_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() region?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() province?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() ville?: string;
  @ApiPropertyOptional({ type: [Number], minItems: 2, maxItems: 2, description: "[longitude, latitude]" })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Désigne le responsable (ADR 0035) : matricule d'un compte ; chaîne vide pour le retirer. Ne donne aucun droit au compte." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Admission d'un corps sous référence provisoire. */
export class AdmitBodyDto extends IdentityDto {
  @ApiPropertyOptional({ example: "AH-2026-004", description: "Référence provisoire ; absente, le site l'attribue (code-année-numéro)" })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40)
  reference?: string;

  @ApiPropertyOptional({ example: "INC-2607", description: "Incident d'origine" })
  @IsOptional() @IsString()
  incidentId?: string;

  @ApiPropertyOptional({ example: "Douar Tinzert", description: "Lieu de découverte" })
  @IsOptional() @IsString() @MaxLength(160)
  foundAt?: string;


  @ApiPropertyOptional({ example: "40-55", description: "Tranche d'âge estimée" })
  @IsOptional() @IsString() @MaxLength(20)
  ageRange?: string;

  @ApiPropertyOptional({ enum: DVI_SAMPLE_VALUES, isArray: true, description: "Prélèvements déjà réalisés" })
  @IsOptional() @IsArray() @IsIn(DVI_SAMPLE_VALUES as unknown as string[], { each: true })
  samples?: (typeof DVI_SAMPLE_VALUES)[number][];
}

export const MORGUE_LEVELS = ["regional", "city"] as const;

/** Création d'un site mortuaire fixe — de ville ou régional, rattaché à un établissement. */
export class CreateMorgueDto {
  @ApiProperty({ example: "Chambre mortuaire — Hôpital Militaire Moulay Ismaïl" })
  @IsString() @MinLength(2) @MaxLength(120)
  nom!: string;
  @ApiProperty({ enum: MORGUE_TYPE_VALUES, description: "field = champ mortuaire ; temporary = morgue temporaire ; hospital = morgue hospitalière ; truck = camion réfrigéré" })
  @IsIn(MORGUE_TYPE_VALUES as unknown as string[])
  type!: (typeof MORGUE_TYPE_VALUES)[number];
  @ApiPropertyOptional({ enum: SIDES, description: "Tenu par un militaire (military) ou par un civil (civil) ; absent : le côté de l'établissement de rattachement. Un site militaire ne se voit d'un compte civil que si le PC FAR le partage." })
  @IsOptional() @IsIn(SIDES as unknown as string[])
  side?: Side;
  @ApiPropertyOptional({ enum: MORGUE_LEVELS, default: "city", description: "regional = institut médico-légal de la région ; city = morgue de ville" })
  @IsOptional() @IsIn(MORGUE_LEVELS as unknown as string[])
  level?: (typeof MORGUE_LEVELS)[number];
  @ApiProperty({ example: "Fès-Meknès" })
  @IsString() @MinLength(1)
  region!: string;
  @ApiPropertyOptional({ example: "Meknès" })
  @IsOptional() @IsString()
  province?: string;
  @ApiProperty({ example: "Meknès" })
  @IsString() @MinLength(1)
  ville!: string;
  @ApiPropertyOptional({ example: "H3", description: "Établissement de rattachement" })
  @IsOptional() @IsString()
  hospitalId?: string;
  @ApiProperty({ minimum: 1, description: "Emplacements réfrigérés" })
  @IsInt() @Min(1)
  capacity!: number;
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;
  @ApiPropertyOptional({ type: [Number], minItems: 2, maxItems: 2, description: "[longitude, latitude] ; absent, celle de l'établissement" })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Responsable désigné (ADR 0035) : matricule d'un compte de la plateforme. Vide : personne (on le désigne plus tard)." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Déploiement d'une morgue mobile (conteneur réfrigéré) sur le terrain. */
export class DeployMobileMorgueDto {
  @ApiProperty({ example: "Morgue mobile n° 2 — conteneur 40 pieds", description: "Désignation de l'unité" })
  @IsString() @MinLength(2) @MaxLength(80)
  nom!: string;
  @ApiPropertyOptional({ enum: ["truck", "field", "temporary"], default: "truck", description: "Camion réfrigéré (défaut), champ mortuaire, morgue temporaire" })
  @IsOptional() @IsIn(["truck", "field", "temporary"])
  type?: "truck" | "field" | "temporary";
  @ApiProperty({ minimum: 1, description: "Emplacements réfrigérés" })
  @IsInt() @Min(1)
  capacity!: number;
  @ApiPropertyOptional({ minimum: 0, description: "Effectif affecté" })
  @IsOptional() @IsInt() @Min(0)
  staff?: number;
  @ApiProperty({ example: "Stade d'Amizmiz", description: "Lieu de déploiement" })
  @IsString() @MinLength(2) @MaxLength(120)
  site!: string;
  @ApiProperty({ type: [Number], minItems: 2, maxItems: 2, example: [-8.24, 31.22], description: "[longitude, latitude]" })
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll!: [number, number];
  @ApiPropertyOptional({ example: "INC-2607", description: "Incident servi" })
  @IsOptional() @IsString()
  incidentId?: string;
  @ApiPropertyOptional({ enum: SIDES, description: "Tenue par un militaire (military, par défaut) ou par un civil (civil) ; un compte civil n'en déploie que des civiles" })
  @IsOptional() @IsIn(SIDES as unknown as string[])
  side?: Side;

  @ApiPropertyOptional({ example: "s.bennani", maxLength: 60, description: "Responsable désigné (ADR 0035) : matricule d'un compte de la plateforme. Vide : personne (on le désigne plus tard)." })
  @IsOptional() @IsString() @MaxLength(60)
  lead?: string;
}

/** Décès en établissement : le corps part vers un site mortuaire, réception à confirmer là-bas. */
export class HospitalDeathDto extends IdentityDto {
  @ApiProperty({ example: "M2", description: "Site mortuaire de destination" })
  @IsString() @MinLength(1)
  mid!: string;
  @ApiPropertyOptional({ description: "Référence ; absente, le site de destination l'attribue" })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40)
  reference?: string;
  @ApiPropertyOptional({ example: "INC-2607" })
  @IsOptional() @IsString()
  incidentId?: string;
  @ApiPropertyOptional({ description: "Identité du patient décédé, si connue" })
  @IsOptional() @IsString() @MaxLength(160)
  identifiedAs?: string;
  @ApiPropertyOptional({ example: "40-55" })
  @IsOptional() @IsString() @MaxLength(20)
  ageRange?: string;
  @ApiPropertyOptional({ description: "Circonstances, service, remarques pour la chaîne de garde" })
  @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

/** Transfert d'un corps vers un autre site mortuaire. */
export class TransferBodyDto {
  @ApiProperty({ example: "M1", description: "Site mortuaire de destination" })
  @IsString() @MinLength(1)
  toMid!: string;
  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

/** Évolution d'un dossier d'identification. */
export class UpdateMortuaryRecordDto extends IdentityDto {
  @ApiPropertyOptional({ enum: DVI_STATUS_VALUES, description: "Étape du parcours d'identification" })
  @IsOptional() @IsIn(DVI_STATUS_VALUES as unknown as string[])
  status?: (typeof DVI_STATUS_VALUES)[number];
  @ApiPropertyOptional({ enum: ID_METHOD_VALUES, description: "Mode d'identification : ADN, empreinte digitale, dentaire, signe corporel" })
  @IsOptional() @IsIn(ID_METHOD_VALUES as unknown as string[])
  idMethod?: (typeof ID_METHOD_VALUES)[number];
  @ApiPropertyOptional({ description: "Date d'identification (ISO 8601)" }) @IsOptional() @IsString() identifiedAt?: string;
  @ApiPropertyOptional({ description: "Identifié par (nom ou matricule)", maxLength: 120 }) @IsOptional() @IsString() @MaxLength(120) identifiedBy?: string;
  @ApiPropertyOptional({ enum: ID_AUTHORITY_VALUES, description: "Autorité qui a signé l'identité : procureur ou police technique ; obligatoire dès « identifié »" })
  @IsOptional() @IsIn(ID_AUTHORITY_VALUES as unknown as string[])
  idAuthority?: (typeof ID_AUTHORITY_VALUES)[number];
  @ApiPropertyOptional({ description: "Nom du signataire ou numéro du procès-verbal", maxLength: 160 }) @IsOptional() @IsString() @MaxLength(160) idAuthorityRef?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;

  @ApiPropertyOptional({ enum: DVI_SAMPLE_VALUES, isArray: true })
  @IsOptional() @IsArray() @IsIn(DVI_SAMPLE_VALUES as unknown as string[], { each: true })
  samples?: (typeof DVI_SAMPLE_VALUES)[number][];

  @ApiPropertyOptional({ description: "Identité confirmée — obligatoire dès « identifié »" })
  @IsOptional() @IsString() @MaxLength(160)
  identifiedAs?: string;

  @ApiPropertyOptional({ description: "Personne à qui le corps est remis — obligatoire à la restitution" })
  @IsOptional() @IsString() @MaxLength(160)
  releasedTo?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160)
  foundAt?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20)
  ageRange?: string;

  /**
   * Mot de passe du compte qui agit (step-up) : identifier ou modifier un
   * dossier engage — la doctrine DVI veut une signature, pas un clic. Vérifié
   * côté serveur, jamais journalisé, jamais écrit dans le dossier.
   */
  @ApiProperty({ description: "Mot de passe du compte qui agit — exigé pour toute modification d'un dossier (identification, correction, restitution)", maxLength: 200 })
  @IsString() @MinLength(1) @MaxLength(200)
  password!: string;
}

// --- Parc d'équipement ------------------------------------------------------

export const EQUIP_CONDITIONS = ["ok", "repair", "oos"] as const;

/** Ajout d'un article au parc d'une unité. */
export class CreateEquipDto {
  @ApiProperty({ example: "Groupe électrogène 20 kVA" })
  @IsString() @MinLength(1) @MaxLength(120)
  desig!: string;

  @ApiProperty({ example: "Énergie", description: "Catégorie" })
  @IsString() @MinLength(1) @MaxLength(60)
  cat!: string;

  @ApiProperty({ minimum: 0, description: "Quantité en parc" })
  @IsInt() @Min(0)
  stock!: number;

  @ApiProperty({ minimum: 0, description: "Seuil d'alerte" })
  @IsInt() @Min(0)
  threshold!: number;

  @ApiProperty({ enum: EQUIP_CONDITIONS, example: "ok" })
  @IsIn(EQUIP_CONDITIONS as unknown as string[])
  cond!: (typeof EQUIP_CONDITIONS)[number];
}

/** Mise à jour d'un article du parc. */
export class UpdateEquipDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120)
  desig?: string;

  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  cat?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsInt() @Min(0)
  stock?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsInt() @Min(0)
  threshold?: number;

  @ApiPropertyOptional({ enum: EQUIP_CONDITIONS })
  @IsOptional() @IsIn(EQUIP_CONDITIONS as unknown as string[])
  cond?: (typeof EQUIP_CONDITIONS)[number];
}

/** Déployer un poste sur une opération (lot V-2). */
export class DeployPostDto {
  @ApiProperty({
    example: "o.ziani",
    description:
      "Matricule du compte à déployer. Il doit occuper un poste déployable (PC tactique, PC FAR, " +
      "responsable abri ou équipement). Le déploiement REMPLACE l'opération qu'il servait.",
  })
  @IsString()
  @MinLength(1)
  matricule!: string;

  @ApiPropertyOptional({ example: "pct_logistique", description: "Le poste à tenir, si le compte en tient plusieurs." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  role?: string;

  @ApiPropertyOptional({ example: "PCT-2", description: "Le PC tactique à compléter, quand il y en a plusieurs." })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postId?: string;
}

// --- postes d'opération sur la carte (lot #12) ---------------------------------

export class CreatePostDto {
  @ApiProperty({ enum: POST_KINDS, description: "Nature du poste : PC opérationnel, PC tactique ou une de ses équipes, PC FAR, abri ou parc d'équipement." })
  @IsIn(POST_KINDS as unknown as string[])
  kind!: (typeof POST_KINDS)[number];

  @ApiProperty({ type: [Number], example: [-7.6, 33.58], description: "Point du poste [lng, lat]." })
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll!: [number, number];

  @ApiPropertyOptional({ description: "Libellé libre — « PC avancé nord »." })
  @IsOptional() @IsString() @MaxLength(60)
  label?: string;

  @ApiPropertyOptional({ description: "Entité représentée : abri (`shelter`) ou unité détentrice du parc (`equipment`)." })
  @IsOptional() @IsString() @MaxLength(40)
  entityId?: string;

  @ApiPropertyOptional({ description: "Compte qui tient un PC ou une équipe — déployé sur l'opération à la pose, sauf celui du PC opérationnel." })
  @IsOptional() @IsString() @MaxLength(60)
  matricule?: string;
}

export class UpdatePostDto {
  @ApiPropertyOptional({ type: [Number], example: [-7.6, 33.58] })
  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @IsNumber({}, { each: true })
  ll?: [number, number];

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(60)
  label?: string;
}

// --- bilan des victimes d'un incident --------------------------------------
/** Une victime nommée : décédé (identification préliminaire), blessé, disparu. */
export class CreateVictimDto extends IdentityDto {
  @ApiProperty({ enum: VICTIM_KIND_VALUES }) @IsIn(VICTIM_KIND_VALUES as unknown as string[]) kind!: (typeof VICTIM_KIND_VALUES)[number];
  @ApiPropertyOptional({ description: "Un militaire, compté à part du bilan ; refusé à un compte civil" }) @IsOptional() @IsBoolean() military?: boolean;
  @ApiPropertyOptional({ maxLength: 300 }) @IsOptional() @IsString() @MaxLength(300) note?: string;
  @ApiPropertyOptional({ description: "Blessé : établissement d'évacuation" }) @IsOptional() @IsString() hospitalId?: string;
  @ApiPropertyOptional({ description: "Disparu : dernier lieu où la personne a été vue", maxLength: 160 }) @IsOptional() @IsString() @MaxLength(160) lastSeen?: string;
}
export class UpdateVictimDto extends IdentityDto {
  @ApiPropertyOptional({ enum: VICTIM_KIND_VALUES }) @IsOptional() @IsIn(VICTIM_KIND_VALUES as unknown as string[]) kind?: (typeof VICTIM_KIND_VALUES)[number];
  @ApiPropertyOptional({ description: "Un militaire, compté à part du bilan ; refusé à un compte civil" }) @IsOptional() @IsBoolean() military?: boolean;
  @ApiPropertyOptional({ maxLength: 300 }) @IsOptional() @IsString() @MaxLength(300) note?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hospitalId?: string;
  @ApiPropertyOptional({ maxLength: 160 }) @IsOptional() @IsString() @MaxLength(160) lastSeen?: string;
}
/** Affectation d'un décédé à une morgue : le dossier s'ouvre là-bas, réception à confirmer. */
export class AssignMorgueDto {
  @ApiProperty({ example: "M1" }) @IsString() @MinLength(1) mid!: string;
}

/** Partager un moyen militaire avec les civils d'un incident. */
export class ShareMeansDto {
  @ApiProperty({ enum: MEANS_KINDS, description: "Nature du moyen : unité, hôpital, hôpital de campagne, morgue ou abri." })
  @IsIn(MEANS_KINDS as unknown as string[])
  kind!: MeansKind;

  @ApiProperty({ example: "U2", description: "Identifiant du moyen partagé." })
  @IsString() @Length(1, 40)
  id!: string;
}
