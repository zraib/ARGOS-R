// ============================================================================
// ARGOS — types du domaine opérationnel (incidents, unités, hôpitaux, abris,
// morgue/DVI, fil d'événements, mouvements).
//
// Les formes correspondent aux types du frontend : c'est le CONTRAT que le
// client généré consomme. Séparés du service pour qu'un module puisse
// dépendre des types sans tirer l'état en mémoire.
// ============================================================================

import type { UnitCapability } from "@/shared/unit-capabilities";
import type { UnitCorps } from "@/shared/unit-corps";
import type { NrbcDetails } from "@/modules/nrbc/nrbc.types";
import type { HospitalKind } from "@/modules/domain/hospitals.data";
import type { EntityLead } from "@/shared/leads";
import type { ShelterNeed } from "@/shared/shelter-needs";
import type { ShelterLayout } from "@/modules/domain/shelter.layout";
import type { MeansKind, MeansShare, Side } from "@/shared/sides";

/**
 * Bilan humain chiffré. Les trois compteurs de base valent pour tout incident ;
 * les deux autres disent la victime PRINCIPALE d'un incident qui ne fait pas
 * de « blessés » au sens propre : infectés pour une épidémie, contaminés pour
 * un incident NRBC ou industriel. L'assistant de déclaration les saisit.
 */
export interface Casualties {
  dead: number;
  injured: number;
  missing: number;
  /** Épidémie : personnes infectées. */
  infected?: number;
  /** NRBC / industriel : personnes contaminées. */
  contaminated?: number;
}

/** Les pertes militaires d'une opération, comptées à part du bilan (réponse 70, ADR 0050). */
export interface MilitaryLosses {
  dead: number;
  injured: number;
  missing: number;
}

/** Ce que les points de tri d'une opération ont compté, les militaires à part. */
export interface Triaged {
  civil: { dead: number; wounded: number };
  military: { dead: number; wounded: number };
}

/** Un geste de commandement : qui, quand, et pourquoi. */
export interface CommandAct {
  /** Matricule. */
  by: string;
  /** Grade et nom, tels qu'ils se lisent au moment du geste. */
  byName: string;
  /** ISO 8601. */
  at: string;
  note?: string;
}

/** Un officier désigné à un poste de commandement, tel qu'il l'était à sa désignation. */
export interface CommandSeat {
  matricule: string;
  name: string;
  /** Rôle tenu (`far_chef`, `pct_operations`…). */
  role: string;
}

/** Le PC FAR activé pour un incident ou une mission. */
export interface FarPost {
  activated: CommandAct;
  /**
   * L'incident pour lequel ce PC FAR a été activé, quand il conduit celui-ci EN
   * PLUS. Absent : il a été activé pour celui-ci.
   */
  leadId?: string;
  seats: CommandSeat[];
  /** Son chef juge l'opération terminée ; le COIA décide. */
  endProposed?: CommandAct;
  ended?: CommandAct;
}

/** Un PC tactique : un par zone, quand le chef du PC FAR le décide. */
export interface TacticalPost {
  /** « PCT-1 », dans l'incident. */
  id: string;
  /** Sa zone d'action ; vide : tout l'incident. */
  zone: string;
  installed: CommandAct;
  seats: CommandSeat[];
}

/** Le dispositif militaire d'un incident : demandé, activé, terminé. */
export interface IncidentCommand {
  /** Le Ministère de l'Intérieur déclenche l'intervention ; le COIA compose. */
  requested?: CommandAct;
  far?: FarPost;
  tactical?: TacticalPost[];
}

/** La clôture d'un incident se fait à deux : le PC tactique propose, l'autorité valide. */
export interface IncidentClosure {
  proposed?: CommandAct;
  /** La dernière proposition a été renvoyée, avec sa raison. */
  refused?: CommandAct;
  validated?: CommandAct;
}

export interface Incident {
  id: string;
  /**
   * `mission` : une intervention que le COIA ouvre sans incident déclaré (aide
   * humanitaire, concours, recherche). Elle vit comme un incident.
   */
  nature?: "mission";
  /** Type d'incident : identifiant du catalogue paramétrable (IncidentTypesService). */
  type: string;
  titre: string;
  region: string;
  /** Adresse / lieu-dit saisi à la déclaration (optionnel). */
  adresse?: string;
  /**
   * Description libre de la situation, saisie (ou proposée par l'assistant) à la
   * déclaration.
   *
   * L'assistant de création la collectait depuis toujours et ne l'envoyait
   * JAMAIS : le récit de ce qui se passait était perdu à l'enregistrement. C'est
   * pourtant la seule prose de la fiche — tout le reste est chiffré ou codé.
   */
  desc?: string;
  sev: "high" | "medium" | "low";
  st: "open" | "prog" | "closed";
  time: string;
  x: number;
  y: number;
  ll: [number, number];
  /** Bilan humain saisi à la déclaration (optionnel). */
  casualties?: Casualties;
  /**
   * Le bilan tel que l'opérateur l'a DÉCLARÉ ou corrigé. `casualties` en est
   * la lecture : jamais moins que les victimes nommées de chaque nature,
   * recalculée à chaque changement — pas un cliquet qui ne redescend jamais.
   */
  declaredCasualties?: { dead: number; injured: number; missing: number };
  /**
   * Les pertes militaires : jamais additionnées à `casualties`, et absentes de
   * tout ce que lit un compte civil (`MeansViewService`). Même lecture que le
   * bilan : jamais moins que les militaires nommés de chaque nature.
   */
  militaryLosses?: MilitaryLosses;
  /** Les pertes militaires telles qu'elles ont été déclarées ou corrigées. */
  declaredMilitary?: MilitaryLosses;
  /** Premiers intervenants rattachés : unités, hôpitaux — et sites mortuaires dès qu'un décès est déclaré. */
  responders?: { units: string[]; hospitals: string[]; morgues?: string[] };
  /** Sous-incidents (aléas secondaires rattachés après la déclaration). */
  subIncidents?: SubIncident[];
  /**
   * Les moyens militaires que le PC FAR laisse voir aux civils de cet incident.
   * Lu par les seuls militaires : un compte civil reçoit les moyens partagés,
   * pas la liste des partages (`MeansViewService`).
   */
  shares?: MeansShare[];
  /** Le dispositif militaire : PC FAR et PC tactique (ADR 0042). */
  command?: IncidentCommand;
  /** Où en est la clôture (ADR 0042). */
  closure?: IncidentClosure;
  /** Volet NRBC (famille, substance, ampleur) — incidents de type `nrbc`. */
  nrbc?: NrbcDetails;
  /** Incident archivé (masqué de la liste active). */
  archived?: boolean;
  /**
   * Déclaration (ISO 8601), posée par le serveur à la création. Absente sur
   * les incidents enregistrés avant qu'elle soit portée : ils ne comptent pas
   * dans l'évolution sur 30 jours — un jour deviné serait un chiffre inventé.
   */
  createdAt?: string;
  /** Clôture (ISO 8601) : posée au passage au statut `closed`, retirée à la réouverture. */
  closedAt?: string;
  /**
   * Ligne du jeu de DÉMONSTRATION (lot V-4).
   *
   * Une montée de version du seed reconstruit ces lignes et conserve ce qu'un
   * utilisateur a créé. Sans ce marqueur, il aurait fallu choisir entre tout
   * écraser — et perdre le travail d'une séance — ou ne rien écraser, auquel cas
   * un nouveau jeu de données n'aurait aucun effet là où il en faut un.
   */
  seeded?: boolean;
}

/** Suppression définitive d'un incident : son identifiant, et le nombre de cascades jouées. */
export interface IncidentDeleted {
  deleted: string;
  cascades: number;
}

/** Aléa secondaire rattaché à un incident principal (mêmes détails qu'un incident). */
export interface SubIncident {
  id: string;
  /** Identifiant d'un sous-type (SubIncidentTypesService). */
  type: string;
  sev: "high" | "medium" | "low";
  note?: string;
  /** Heure « HH:MM » du rattachement, à l'heure du serveur. Voir `createdAt`. */
  time: string;
  /** Instant du rattachement (ISO) — absent des lignes écrites avant ce champ. */
  createdAt?: string;
  /** Localisation propre du sous-incident [lng, lat] (optionnel). */
  ll?: [number, number];
  /** Bilan humain propre au sous-incident (optionnel). */
  casualties?: Casualties;
  /** Intervenants rattachés au sous-incident (IDs d'unités / d'hôpitaux). */
  responders?: { units: string[]; hospitals: string[] };
}

export interface Unit {
  id: string;
  /** Ligne du jeu de démonstration — voir `Incident.seeded`. */
  seeded?: boolean;
  nom: string;
  ville: string;
  cmdt: string;
  eff: number;
  dispo: "ready" | "deployed" | "standby";
  readiness: number;
  /** Ce que l'unité sait faire ; absent tant que personne ne l'a déclaré. */
  capabilities?: UnitCapability[];
  /** Corps d'appartenance (FAR, Gendarmerie Royale, DGSN, Protection Civile, Forces auxiliaires) ; absent tant qu'il n'est pas déclaré. */
  corps?: UnitCorps;
  /** Commandant désigné, un compte de la plateforme (ADR 0035) ; `cmdt` en reprend alors le nom. */
  lead?: EntityLead;
  /** Région administrative, déduite de la ville ou de la position par le serveur ; jamais saisie. */
  region?: string;
  x: number;
  y: number;
  ll: [number, number];
}

/** Les entités qui rendent compte : celles qu'un responsable tient. Un parc se lit en direct dans son stock. */
export const SITREP_KINDS = ["hospital", "field_hospital", "unit", "shelter", "morgue"] as const;
export type SitrepKind = (typeof SITREP_KINDS)[number];

/**
 * Compte rendu de situation d'une entité. Trois champs saisis, le reste
 * photographié : un compte rendu long n'est pas rendu.
 */
export interface Sitrep {
  id: string;
  /** Numéro d'ordre — un compte rendu publié est immuable et numéroté. */
  number: number;
  entityKind: SitrepKind;
  entityId: string;
  /** État général en un mot : nominal, tendu, débordé. */
  state: "nominal" | "strained" | "overwhelmed";
  /** Besoins exprimés en clair. */
  needs?: string;
  /** Prochain point attendu / action en cours. */
  nextPoint?: string;
  /** Photographie automatique des chiffres de l'entité au moment du rendu. */
  snapshot?: Record<string, number>;
  author: string;
  /** Les opérations que l'entité servait en rendant compte. */
  incidentIds?: string[];
  publishedAt: string;
  /** Compte rendu de démonstration : retiré quand `SEED_DEMO_DATA` passe à `off`. */
  seeded?: true;
}

/** Un compte rendu tel que l'écran le reçoit : l'entité a un nom et un côté, son auteur un nom. */
export interface SitrepView extends Omit<Sitrep, "seeded"> {
  nom: string;
  side: Side;
  byName: string;
}

/** Comptes rendus, du plus récent au plus ancien, et la cadence attendue. */
export interface SitrepList {
  sitreps: SitrepView[];
  /** Cadence attendue en minutes, dérivée du niveau d'alerte national. */
  cadenceMin: number;
}

/** Entité en retard de compte rendu. */
export interface MissingSitrep {
  entityKind: Sitrep["entityKind"];
  entityId: string;
  nom: string;
  /** Dernier compte rendu publié (ISO 8601), `null` s'il n'y en a jamais eu. */
  lastAt: string | null;
  /** Retard en minutes au-delà de la cadence ; `-1` pour une entité qui n'a jamais rendu compte. */
  overdueMin: number;
}

/** Un retard tel que l'écran le reçoit : qui en répond, et la dernière relance (ADR 0075). */
export interface MissingSitrepView extends MissingSitrep {
  /** Les noms de ceux qui répondent de l'entité. */
  holders: string[];
  /** La dernière relance, depuis le dernier compte rendu. */
  reminder?: SitrepReminder;
}

export interface SitrepReminder {
  at: string;
  /** À partir de quand l'entité peut être relancée de nouveau (ISO 8601). */
  againAt: string;
  byName: string;
}

/** Entités en retard de compte rendu, et la cadence attendue. */
export interface MissingSitreps {
  missing: MissingSitrepView[];
  /** Cadence attendue en minutes, dérivée du niveau d'alerte national. */
  cadenceMin: number;
}

/** Niveau d'alerte national : 1 routine, 2 vigilance, 3 vigilance renforcée, 4 urgence nationale. */
export interface AlertLevel {
  level: 1 | 2 | 3 | 4;
  /** La dernière décision : d'où l'on venait, qui l'a prise et pourquoi. Absente sur une station neuve. */
  change?: AlertLevelChange;
}

export interface AlertLevelChange extends CommandAct {
  from: 1 | 2 | 3 | 4;
}

export interface Hospital {
  id: string;
  nom: string;
  ville: string;
  /** Région administrative de rattachement. */
  region?: string;
  /** Province / préfecture de rattachement. */
  province?: string;
  /**
   * Réseau et échelon de l'établissement — pilote le symbole cartographique.
   * Absent sur les données créées avant l'introduction du champ : le frontend
   * retombe alors sur « civil » (voir lib/hospitals.ts, hospKind).
   */
  kind?: HospitalKind;
  /** Directeur désigné, un compte de la plateforme (ADR 0035). */
  lead?: EntityLead;
  /**
   * Lits réservés pour des blessés qui ne sont pas encore arrivés (ADR 0048).
   * Libres = armés − occupés − réservés.
   */
  reserved?: number;
  /** Nature de la structure (CHU militaire, hôpital général, régional…). */
  type?: string;
  lits: number;
  occ: number;
  rea: number;
  reaOcc: number;
  staff: number;
  amb: number;
  heli: number;
  x: number;
  y: number;
  ll: [number, number];
  /**
   * Dernière déclaration de l'état de l'établissement (ISO 8601) : posée quand
   * un opérateur met à jour son occupation, son effectif ou sa flotte.
   *
   * ABSENTE, l'établissement n'a rien déclaré : `occ`, `reaOcc`, `staff`,
   * `amb` et `heli` valent alors zéro faute de mieux, et ne disent RIEN — ni
   * lits libres, ni saturation. Les écrans affichent « non renseigné », et les
   * propositions automatiques ne le comptent pas comme disponible.
   */
  reportedAt?: string;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

/**
 * Service de soins d'un établissement (réanimation, chirurgie, urgences…).
 * Piloté par le responsable de SON hôpital — le cantonnement est appliqué par
 * le `ScopeGuard`, ce service ne connaît pas la notion de responsable.
 * Identifiant anglais `Ward` pour ne pas confondre avec les « services » NestJS.
 */
export interface HospitalWard {
  id: string;
  /** Hôpital de rattachement. */
  hid: string;
  nom: string;
  lits: number;
  occ: number;
  statut: "open" | "saturated" | "closed";
  /** Médecin-chef du service. */
  chef?: string;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

/**
 * Abri d'hébergement, piloté par son responsable. Repris du catalogue statique
 * (`catalog.data.ts`) mais désormais MUTABLE : c'est `DomainService` qui fait
 * autorité, et `CatalogService` sert cette liste vivante à l'écran /abris.
 */
export interface Shelter {
  id: string;
  nom: string;
  ville: string;
  /** Région et province d'implantation (référentiel), quand elles sont connues. */
  region?: string;
  province?: string;
  /** Position [lng, lat] : celle de la ville du référentiel, sinon du chef-lieu. Sert à la carte. */
  ll?: [number, number];
  /**
   * Typologie : camp de tentes, bâtiment en dur, ou les deux (hybride,
   * ADR 0054). Absent sur les abris enregistrés avant la typologie — lus
   * comme « en dur, nature inconnue ».
   */
  kind?: "tentes" | "dur" | "hybride";
  /** Tenu par un militaire ou par un civil ; absent = civil. Un abri militaire se cache aux civils comme tout moyen militaire. */
  side?: Side;
  building?: "dedie" | "ecole" | "college" | "lycee" | "autre";
  /**
   * Camp de tentes ou hybride : la capacité en découle (tentes × personnes par
   * tente). `perTent` manque quand un plan composé mêle plusieurs tentes.
   */
  tents?: number;
  perTent?: number;
  /** Hybride : les places du bâtiment ; le reste de la capacité est sous tente. */
  hardCapacity?: number;
  capacity: number;
  /**
   * Le plan que le responsable a composé (ADR 0054). Présent, il fait foi : le
   * type, les tentes et la capacité en sont déduits.
   */
  layout?: ShelterLayout;
  occupants: number;
  staff: number;
  supplies: "ok" | "low" | "critical";
  /** Besoins choisis dans la liste (ADR 0035), dans l'ordre de la liste. */
  needItems?: ShelterNeed[];
  /** Ce que la liste ne dit pas, en clair (« — » sinon). */
  needs: string;
  /** Responsable désigné, un compte de la plateforme (ADR 0035). */
  lead?: EntityLead;
  /**
   * L'incident dont l'abri accueille les sinistrés (ADR 0036). Absent pour un
   * abri hors opération (permanent, pré-positionné). Un lecteur qui ne voit
   * pas cet incident reçoit `incidentElsewhere` à la place (ADR 0032).
   */
  incidentId?: string;
  /** L'abri sert un incident hors de la portée du lecteur : son identifiant est tu. */
  incidentElsewhere?: boolean;
  adults: number;
  children: number;
  elderly: number;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

// --- Morgue / identification des victimes (DVI) -----------------------------
// Modélisé sur les pratiques d'identification des victimes de catastrophe :
// un site mortuaire accueille des corps sous référence provisoire, qui suivent
// un parcours d'identification jalonné de prélèvements, puis sont restitués aux
// familles. Le registre est horodaté à chaque étape.

/** Nature d'un site mortuaire : champ mortuaire, morgue temporaire, morgue hospitalière, camion réfrigéré. */
export const MORGUE_TYPES = ["field", "temporary", "hospital", "truck"] as const;
export type MorgueType = (typeof MORGUE_TYPES)[number];

/**
 * Statut d'un site : opérationnel, partiel, non opérationnel (`closed`) — et
 * `full`, DÉRIVÉ, quand la capacité est atteinte (jamais saisi, toujours lu).
 */
export type MorgueStatus = "op" | "partial" | "closed" | "full";

/** Site mortuaire (permanent ou de circonstance), ou morgue MOBILE déployée sur le terrain. */
export interface MorgueSite {
  id: string;
  nom: string;
  ville: string;
  /** Emplacements réfrigérés. */
  capacity: number;
  /** Effectif affecté au site (médecins légistes, techniciens). */
  staff: number;
  statut: MorgueStatus;
  /** Nature du site ; absente sur les données antérieures (déduite du rattachement et de la mobilité). */
  type?: MorgueType;
  /** Fixe (institut, chambre mortuaire) ou mobile (conteneur réfrigéré déployable) ; absent = fixe. */
  kind?: "fixed" | "mobile";
  /**
   * Tenu par un militaire ou par un civil. Absent : celui de l'établissement de
   * rattachement ; une morgue mobile est militaire, un autre site est civil.
   */
  side?: Side;
  /**
   * Échelon d'un site fixe — la morgue suit la logique des hôpitaux : une
   * morgue **de ville** (chambre mortuaire d'un établissement) ou une morgue
   * **régionale** (institut médico-légal, plus grande et mieux équipée).
   */
  level?: "regional" | "city";
  region?: string;
  province?: string;
  /** L'établissement de santé auquel la morgue est rattachée. */
  hospitalId?: string;
  /** Code court des références (« RBT-2026-012 »). */
  code?: string;
  ll?: [number, number];
  /** Responsable désigné, un compte de la plateforme (ADR 0035). */
  lead?: EntityLead;
  /** Le compte qui lit valide-t-il l'identité et la remise des corps de ce site ? Posé à la lecture, jamais enregistré. */
  validates?: boolean;
  /** Morgue mobile : où elle est déployée, pour quel incident, depuis quand, par qui — `null` une fois repliée. */
  deployment?: { site: string; ll: [number, number]; incidentId?: string; at: string; by: string } | null;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

/**
 * Étapes de la chaîne de garde d'un corps (pratiques DVI / CICR) : chaque
 * changement de responsabilité est daté et signé — c'est la traçabilité
 * entre l'hôpital, le terrain et les sites mortuaires.
 */
export const CUSTODY_STEPS = ["recovered", "hospital", "transferred", "received", "released"] as const;
export type CustodyStep = (typeof CUSTODY_STEPS)[number];

export interface CustodyEvent {
  at: string;
  step: CustodyStep;
  from?: string;
  to?: string;
  /** Qui a acté l'étape (matricule). */
  by: string;
  note?: string;
}

/** Étapes du parcours d'identification. */
export const DVI_STATUSES = ["unidentified", "in_progress", "identified", "released"] as const;
export type DviStatus = (typeof DVI_STATUSES)[number];

/** Prélèvements post-mortem servant à l'identification. */
export const DVI_SAMPLES = ["dna", "dental", "fingerprint"] as const;
export type DviSample = (typeof DVI_SAMPLES)[number];

/** Mode d'identification retenu : ADN, empreinte digitale, dentaire, signe corporel. */
export const ID_METHODS = ["dna", "fingerprint", "dental", "body_mark"] as const;
export type IdMethod = (typeof ID_METHODS)[number];

/** L'autorité qui signe l'identité d'un corps : procureur, police technique et scientifique (réponse 72). */
export const ID_AUTHORITIES = ["prosecutor", "forensic_police"] as const;
export type IdAuthority = (typeof ID_AUTHORITIES)[number];

export type Sex = "m" | "f" | "unknown";

/**
 * Identité d'une personne, telle qu'on la connaît — préliminaire sur le
 * terrain, confirmée à la morgue. Chaque champ est absent tant qu'il est
 * inconnu : l'écran dit alors « non identifié », il n'invente rien.
 */
export interface PersonIdentity {
  lastName?: string;
  firstName?: string;
  /** Carte nationale d'identité, si elle existe. */
  cni?: string;
  sex?: Sex;
  /** Âge (années), si connu. */
  age?: number;
}

/**
 * Enregistrement d'un corps admis dans un site mortuaire.
 * `reference` est la référence PROVISOIRE attribuée à l'admission : elle reste
 * l'identifiant opérationnel tant que l'identité n'est pas confirmée.
 */
export interface MortuaryRecord {
  id: string;
  /** Site mortuaire de rattachement. */
  mid: string;
  reference: string;
  /** Incident d'origine, s'il est connu. */
  incidentId?: string;
  /** Lieu de découverte. */
  foundAt?: string;
  sex?: "m" | "f" | "unknown";
  ageRange?: string;
  status: DviStatus;
  samples: DviSample[];
  /** Identité confirmée — exigée dès le statut « identifié ». */
  identifiedAs?: string;
  /** Personne à qui le corps a été restitué — exigée au statut « restitué ». */
  releasedTo?: string;
  // --- identité et identification (reprennent la préliminaire du terrain, complétée à la morgue) ---
  lastName?: string;
  firstName?: string;
  cni?: string;
  age?: number;
  /** Heure du décès (ISO 8601), corrigée à la morgue ; absente = non connue. */
  deathAt?: string;
  /** Mode d'identification retenu, quand et par qui, note. */
  idMethod?: IdMethod;
  identifiedAt?: string;
  identifiedBy?: string;
  /** L'autorité qui a signé l'identité, et la référence de son acte (nom du signataire, numéro du procès-verbal). */
  idAuthority?: IdAuthority;
  idAuthorityRef?: string;
  note?: string;
  /** La victime de l'incident dont ce dossier est issu, s'il vient du terrain. */
  victimId?: string;
  /** D'où vient le corps : un hôpital ou un hôpital de campagne (décès en établissement), ou le terrain. */
  origin?: BodyOrigin;
  /** La chaîne de garde, dans l'ordre ; absente sur les dossiers antérieurs. */
  custody?: CustodyEvent[];
  /** Transfert annoncé par l'expéditeur, réception à confirmer par le site : le corps n'est pas encore « chez lui ». */
  pendingReceipt?: boolean;
  /**
   * Les modifications du dossier, dans l'ordre : qui, quand, quels champs,
   * avant → après. C'est la traçabilité que l'identification progressive
   * exige — chaque détail ajouté ou corrigé se retrouve ici, signé.
   */
  history?: RecordChange[];
  /** Horodatages ISO 8601 : admission et dernière évolution. */
  admittedAt: string;
  updatedAt: string;
  /** Le compte ne lit pas les noms : ils ne sont pas dans cette réponse (`names.ts`). */
  namesHidden?: true;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

/** Ce qu'on dit d'un mort en l'annonçant à une morgue. */
export interface DeathInput extends PersonIdentity {
  /** La morgue qui le reçoit. */
  mid: string;
  reference?: string;
  incidentId?: string;
  /** La personne du bilan de cette opération, quand elle y est déjà nommée. */
  victimId?: string;
  military?: boolean;
  identifiedAs?: string;
  ageRange?: string;
  note?: string;
  deathAt?: string;
}

/** Le lieu qu'un corps quitte pour une morgue. */
export interface BodyOrigin {
  kind: "hospital" | "field_hospital" | "field";
  /** L'établissement ; absent quand le corps vient du terrain. */
  id?: string;
  label: string;
}

/** Une modification d'un dossier mortuaire : signée, datée, champ par champ. */
export interface RecordChange {
  at: string;
  by: string;
  /** Les champs touchés, dans l'ordre de la saisie. */
  fields: string[];
  /** Valeurs avant et après, pour ces seuls champs (absent = non renseigné). */
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

// --- bilan des victimes d'un incident --------------------------------------
// Les compteurs (`casualties`) disent COMBIEN ; les victimes nommées disent
// QUI, quand les intervenants le savent : identification préliminaire d'un
// décédé (à confirmer par la morgue d'affectation), blessé évacué, disparu.

export const VICTIM_KINDS = ["dead", "injured", "missing"] as const;
export type VictimKind = (typeof VICTIM_KINDS)[number];

export interface IncidentVictim extends PersonIdentity {
  id: string;
  incidentId: string;
  kind: VictimKind;
  /** Un militaire : compté dans `Incident.militaryLosses`, pas dans le bilan ; un compte civil ne reçoit pas cette fiche. */
  military?: true;
  note?: string;
  /** Décédé : heure du décès si connue. */
  deathAt?: string;
  /** Décédé : morgue d'affectation et dossier ouvert là-bas. */
  morgueId?: string;
  recordId?: string;
  /** Blessé : établissement d'évacuation ; il reste écrit s'il y meurt. */
  hospitalId?: string;
  /** Disparu : dernier lieu où la personne a été vue. */
  lastSeen?: string;
  createdAt: string;
  updatedAt: string;
  /** Qui a saisi / corrigé (matricule). */
  by: string;
  /** Le compte ne lit pas les noms : ils ne sont pas dans cette réponse (`names.ts`). */
  namesHidden?: true;
}

/** Les teintes d'une ligne du fil ; le poste leur donne sa couleur (`lib/feed.ts`). */
export const FEED_TINTS = ["bg-danger-500", "bg-or-500", "bg-blue-500", "bg-green-500", "bg-rdia-500", "bg-sky-500", "bg-slate-500", "bg-gray-400"] as const;
export type FeedTint = (typeof FEED_TINTS)[number];

export interface FeedItem {
  /** Heure « HH:MM » à l'heure du serveur, sans le jour. Voir `at`. */
  time: string;
  /** Instant de l'événement (ISO) — absent des lignes écrites avant ce champ. */
  at?: string;
  c: FeedTint;
  txt: string;
  /**
   * Incident concerné, quand la ligne en concerne un.
   *
   * Sans ce champ, reconstituer le fil d'une opération obligerait à chercher son
   * identifiant DANS le texte — une heuristique qui rate dès qu'une formulation
   * change, et qui rate en silence. Sur une plateforme de commandement, une
   * ligne de journal manquante ne se remarque pas.
   */
  incidentId?: string;
  /** Le moyen dont parle la ligne : elle se tait pour un compte qui ne le voit pas. */
  about?: { kind: MeansKind; id: string };
}

// --- postes d'opération sur la carte (lot #12) ---------------------------------

/** Natures de poste posables sur la carte d'une opération. */
export const POST_KINDS = [
  "pco_operations", "pct_chef", "pct_operations", "pct_logistique", "pct_securite", "far_chef", "shelter", "equipment",
] as const;
export type PostKind = (typeof POST_KINDS)[number];

/**
 * Un poste posé sur la carte d'une opération : un PC (opérationnel, tactique,
 * FAR), une équipe du PC tactique, un abri ou un parc d'équipement, à un point
 * précis.
 *
 * Un poste désigne une INSTANCE, jamais une nature : ce compte-ci (déployé à la
 * pose, sauf celui du PC opérationnel, qui tient toute la région) ou cette
 * entité-ci (un abri, un parc). Une instance n'est posée qu'une fois.
 */
export interface IncidentPost {
  id: string;
  incidentId: string;
  kind: PostKind;
  ll: [number, number];
  /** Libellé libre — « PC avancé nord ». */
  label?: string;
  /** Entité représentée : identifiant de l'abri (`shelter`) ou de l'unité détentrice du parc (`equipment`). */
  entityId?: string;
  /** Compte qui tient un PC ou une équipe. */
  matricule?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
