import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import {
  assignableRoles,
  canAssignMultipleRoles,
  defaultRoleFeatures,
  FEATURE_GRANTS,
  isRole,
  LEGACY_ROLE_MAP,
  MODULE_FEATURES,
  ROLES,
  ROLE_LABELS,
  type Role,
} from "@/shared/permissions";
import {
  type Assignments,
  type Charge,
  CIVIL_ROLES,
  MORGUE_TYPE_OF_ROLE,
  REGIONAL_ROLES,
  RESPONSIBILITY_LABELS,
  ROLE_RESPONSIBILITY,
  type ResponsibilityKind,
  type Responsible,
  SCOPE_LABELS,
  UNIQUE_PER_REGION_ROLES,
  assignmentsAt,
  chargesOf,
  holdsEntity,
  holdsTwoEntities,
  isCollaborateurCivil,
  isDeployableRole,
  isResponsibilityKind,
  isScopeKey,
  keptBy,
  mandatoryScopeKeysOf,
  requiredAssignments,
  scopeKeysOf,
} from "@/shared/responsibilities";
import { type Arme, rankTitle } from "@/shared/armes";
import type { ScopeResolver } from "@/common/ports/scope-resolver.port";
import { type LeadCandidate, leadLabel } from "@/shared/leads";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { SerialWriter } from "@/common/serial-writer";
import { IAM_STORE, type IamSnapshot, type IamStore } from "@/modules/iam/iam.store";
import { generateTempCode, hashPassword, isPasswordHash, safeEqual, verifyPassword } from "@/modules/iam/password-hash";
import { isSealedCode, openCode, sealCode } from "@/modules/iam/temp-code-seal";

/**
 * Compte utilisateur géré (registre serveur). En production, ces identités sont
 * la source de vérité côté Keycloak ; ici le registre est in-memory (Phase 0/1)
 * et applique le RBAC + les règles d'attribution de rôles côté serveur.
 */
export interface ManagedUser {
  id: string;
  /** Identifiant de connexion (libellé d'interface : « nom d'utilisateur »). */
  matricule: string;
  nom: string;
  prenom?: string;
  /** Téléphone de contact (SMS d'astreinte, annuaire). */
  phone?: string;
  grade?: string;
  /** Arme ou service (`shared/armes.ts`), lue avec le grade devant le nom ; `null` : retirée par un administrateur. */
  arme?: Arme | null;
  roles: Role[];
  /**
   * Entités affectées (portée ABAC), une par nature de responsabilité :
   * `{ hospital: "H4" }` pour un Responsable Hôpital. Obligatoire pour tout
   * rôle `resp_*` — un responsable sans entité ne peut rien piloter.
   */
  assignments?: Assignments;
  passwordChanged: boolean;
  /**
   * Empreinte scrypt du mot de passe posé par l'utilisateur (`scrypt$…`,
   * voir password-hash.ts) — jamais le mot de passe lui-même. Un instantané
   * antérieur peut encore porter un mot de passe en clair : il est migré au
   * chargement du registre.
   */
  password?: string;
  /** Code temporaire, effacé dès que l'utilisateur pose son mot de passe. */
  tempPassword: string | null;
  activatedByAdmin: boolean;
  disabled: boolean;
  /**
   * Session ouverte : posé à la connexion, retiré à la déconnexion et à la
   * suspension. État de session, jamais repris d'un enregistrement.
   */
  online: boolean;
  /** Photo de profil (data URL, redimensionnée côté client). */
  photo?: string;
  builtin?: boolean;
  createdBy: string;
  createdAt: string;
  lastLogin: string | null;
  /**
   * « Mot de passe oublié » posé depuis l'écran de connexion (ISO 8601), en
   * attente qu'un administrateur régénère le code provisoire. Effacée dès que
   * le code est régénéré, qu'un mot de passe est posé, ou que le compte se
   * reconnecte de lui-même — la demande n'a alors plus d'objet.
   */
  resetRequestedAt?: string | null;
}

/** Une entité tenue par un compte, avec son nom : de quoi passer de l'une à l'autre (ADR 0058). */
export interface HeldEntity extends Charge {
  name: string;
}

/** Projection publique : jamais de mot de passe ; code temporaire masqué. */
export interface ManagedUserPublic {
  id: string;
  matricule: string;
  nom: string;
  prenom?: string;
  phone?: string;
  /** Le grade seul, tel que l'administrateur le choisit. */
  grade?: string;
  arme?: Arme;
  /** Le grade et l'arme, comme ils se lisent devant le nom : « Colonel d'infanterie ». */
  title?: string;
  roles: Role[];
  /** Entités affectées (portée ABAC) — visible dans l'écran d'administration. */
  assignments?: Assignments;
  status: "active" | "inactive";
  activatedByAdmin: boolean;
  hasTempCode: boolean;
  /** Session ouverte ET compte actif dans les dernières minutes (voir `PRESENCE_WINDOW_MS`). */
  online: boolean;
  photo?: string;
  builtin: boolean;
  createdBy: string;
  createdAt: string;
  lastLogin: string | null;
  /** Demande de réinitialisation en attente — l'écran d'administration la signale. */
  resetRequestedAt: string | null;
}

/** Un compte créé, et son code provisoire — montré UNE fois à l'administrateur. */
export interface CreatedAccount {
  user: ManagedUserPublic;
  tempPassword: string;
}

/** Code provisoire d'un compte : `null` une fois le mot de passe choisi. */
export interface TempCode {
  tempPassword: string | null;
}

/** Fonctions activées pour UN rôle, par fonction. */
export type RoleFeatureSet = Record<string, boolean>;

/** Fonctions activées, par rôle puis par fonction. */
export type RoleFeatures = Record<Role, RoleFeatureSet>;

/** Suppression d'un compte : un simple accusé, sans l'identifiant. */
export interface UserDeleted {
  deleted: true;
}

/** Profil du compte courant (identité + photo, pour la page profil). */
export interface OwnProfile {
  matricule: string;
  /** Nom affiché (« Prénom Nom »). */
  nom: string;
  /** Le grade et l'arme, comme ils se lisent devant le nom : « Colonel d'infanterie ». */
  grade?: string;
  roles: Role[];
  photo?: string;
}

/** Ce que rend la mise à jour de son propre profil : le nom enregistré et la photo. */
export interface UpdatedProfile {
  /** Nom affiché (« Prénom Nom »), comme dans le profil. */
  nom: string;
  photo?: string;
}

/** Code provisoire tiré par le générateur cryptographique (voir password-hash.ts). */
const generateTempPassword = generateTempCode;

/** Nom affiché d'un compte : « Prénom Nom » si le prénom est renseigné. */
export function displayName(u: { nom: string; prenom?: string }): string {
  return u.prenom ? `${u.prenom} ${u.nom}` : u.nom;
}

/**
 * Applique un nom affiché saisi par l'utilisateur (« Prénom Nom »). Le profil
 * montre le nom complet ; l'enregistrer tel quel dans `nom` doublait le
 * prénom (« Karim Karim Bennani »). S'il commence par le prénom connu, seul le
 * reste devient le nom ; sinon le nom complet saisi remplace prénom et nom.
 */
export function setDisplayName(u: { nom: string; prenom?: string }, saisi: string): void {
  const full = saisi.trim().replace(/\s+/g, " ");
  if (!full) return;
  if (u.prenom && full.toLowerCase().startsWith(`${u.prenom.toLowerCase()} `)) {
    u.nom = full.slice(u.prenom.length + 1);
    return;
  }
  u.prenom = undefined;
  u.nom = full;
}

/** Ce que l'annuaire et les fiches disent d'un compte : son nom, et le grade et l'arme qui se lisent devant. */
function identityOf(u: ManagedUser): LeadCandidate {
  const grade = rankTitle(u);
  return { matricule: u.matricule, nom: displayName(u), ...(grade ? { grade } : {}), roles: [...u.roles] };
}

/** Une arme est militaire : ni une autorité civile ni une cellule du PC opérationnel n'en porte. */
function assertCivilHasNoArme(roles: readonly Role[], arme: string | undefined): void {
  const civil = arme ? roles.find((r) => isCollaborateurCivil(r)) : undefined;
  if (civil) throw new BadRequestException(`${ROLE_LABELS[civil]} : un compte civil ne porte pas d'arme militaire.`);
}

function userActive(u: ManagedUser): boolean {
  if (u.disabled) return false;
  return u.passwordChanged || u.activatedByAdmin;
}

function toPublic(u: ManagedUser, online: boolean): ManagedUserPublic {
  return {
    id: u.id,
    matricule: u.matricule,
    nom: u.nom,
    prenom: u.prenom,
    phone: u.phone,
    grade: u.grade,
    arme: u.arme ?? undefined,
    title: rankTitle(u),
    roles: u.roles,
    assignments: u.assignments,
    status: userActive(u) ? "active" : "inactive",
    activatedByAdmin: u.activatedByAdmin,
    hasTempCode: !u.passwordChanged && !!u.tempPassword,
    online,
    photo: u.photo,
    builtin: !!u.builtin,
    createdBy: u.createdBy,
    createdAt: u.createdAt,
    lastLogin: u.lastLogin,
    resetRequestedAt: u.resetRequestedAt ?? null,
  };
}

/**
 * Présence : passé ce délai sans requête authentifiée, un compte connecté
 * n'est plus compté en ligne. L'application ouverte interroge l'API en continu
 * (boucles ouvertes, posture) ; un navigateur fermé, un poste en veille ou une
 * liaison coupée se taisent, et le compte sort de la présence sans que
 * personne ait à le déclarer.
 */
export const PRESENCE_WINDOW_MS = 5 * 60_000;

/** Motif d'un refus de changement de mot de passe — stable, lu par le poste. */
export type PasswordRefusalCode = "current_password_invalid" | "password_unchanged";

/**
 * Changement de mot de passe refusé (400). Le corps porte `code`, pour que
 * l'écran choisisse sa phrase sans lire le message français.
 */
export class PasswordChangeRefused extends BadRequestException {
  constructor(
    readonly code: PasswordRefusalCode,
    message: string,
  ) {
    super({ statusCode: 400, error: "Bad Request", message, code });
  }
}

/** Identifiant technique du compte fondateur (historique : ne pas renommer). */
const FOUNDER_ID = "u-benjelloun";

/** Code initial du fondateur en développement et en test — jamais en production. */
const DEV_FOUNDER_CODE = "ARGOS-2026";

/** Mot de passe des deux comptes de démonstration déjà « activés » du seed. */
const DEMO_PASSWORD = "argos";
const DEMO_PASSWORD_ACCOUNTS = new Set(["h.alami", "y.tazi"]);

/** Codes temporaires écrits dans le code source (seed et documentation). */
const PUBLISHED_CODES = new Set([DEV_FOUNDER_CODE, "A7X2-K9D3", "Q4M8-P2L6", "Z9C1-H5R7", "OPCOM-2026", ...["WALI", "ZONE", "COIA", "MI", "SG", "PCO", "LOG", "TECH", "COM", "PCT", "SEC", "OPS", "SOUTIEN", "FAR", "PLAN", "SYNTH", "FARLOG", "HOSP", "HMC", "ABRI", "MORGUE", "PARC"].map((c) => `${c}-2026`)]);

/**
 * Code initial du compte fondateur EN PRODUCTION. `FOUNDER_INITIAL_CODE`
 * (écrit dans `.env` par l'installeur, qui l'affiche à la fin) ; à défaut, un
 * code tiré au hasard et donné UNE fois dans le journal de l'API. Jamais un
 * code fixe : le code source n'ouvre aucune station.
 */
function founderInitialCode(): string {
  const configured = (process.env.FOUNDER_INITIAL_CODE ?? "").trim();
  if (configured.length >= 8 && !PUBLISHED_CODES.has(configured)) return configured;
  const code = generateTempCode();
  new Logger("Comptes").warn(
    `FOUNDER_INITIAL_CODE absent ou trop court : code initial du compte fondateur m.zraib = ${code} ` +
      "(valable jusqu'à la première connexion, qui impose un mot de passe personnel).",
  );
  return code;
}

/** L'opération autour de laquelle le dispositif de démonstration est armé, et sa région. */
const DEMO_INCIDENT = "INC-2616";
const DEMO_REGION = "Marrakech-Safi";

/** Le dispositif ORSEC de démonstration : identifiant, matricule, prénom, nom, grade, rôle, code. */
const DEMO_CELLULES: readonly (readonly [string, string, string, string, string | undefined, Role, string])[] = [
  ["u-coia-demo", "a.berrami", "Adil", "Berrami", "Colonel-major", "coia", "COIA"],
  ["u-far-chef-demo", "t.mansouri", "Tarik", "Mansouri", "Colonel", "far_chef", "FAR"],
  ["u-far-plan-demo", "d.rami", "Driss", "Rami", "Commandant", "far_planification", "PLAN"],
  ["u-far-ops-demo", "b.haddad", "Bilal", "Haddad", "Commandant", "far_operations", "SYNTH"],
  ["u-far-log-demo", "f.alaoui", "Fouad", "Alaoui", "Commandant", "far_logistique", "FARLOG"],
  ["u-pct-chef-demo", "m.kettani", "Mehdi", "Kettani", "Lt-Colonel", "pct_chef", "PCT"],
  ["u-pct-sec-demo", "h.amrani", "Hassan", "Amrani", "Commandant", "pct_securite", "SEC"],
  ["u-pct-ops-demo", "z.lahlou", "Zineb", "Lahlou", "Capitaine", "pct_operations", "OPS"],
  ["u-pct-log-demo", "y.sabri", "Youssef", "Sabri", "Capitaine", "pct_logistique", "SOUTIEN"],
  ["u-interieur-demo", "s.guerraoui", "Samir", "Guerraoui", undefined, "interieur", "MI"],
  ["u-sg-demo", "a.naciri", "Amina", "Naciri", "Administratrice générale", "pco_secretariat", "SG"],
  // Identifiant d'avant l'organisation ORSEC, gardé : une station existante le connaît.
  ["u-opcom-demo", "o.chraibi", "Nabil", "Chraibi", "Commissaire divisionnaire", "pco_operations", "PCO"],
  ["u-pco-log-demo", "k.filali", "Karim", "Filali", "Ingénieur principal", "pco_logistique", "LOG"],
  ["u-pco-tech-demo", "l.berrada", "Leila", "Berrada", "Ingénieure en chef", "pco_technique", "TECH"],
  ["u-pco-com-demo", "i.ouazzani", "Imane", "Ouazzani", "Attachée de presse", "pco_communication", "COM"],
];

/** Une équipe en réserve, sur aucune opération : de quoi activer un second PC FAR sans dégarnir le premier. */
const DEMO_RESERVE: readonly (readonly [string, string, string, string, string, Role, string])[] = [
  ["u-far-chef-res", "r.benjelloun", "Reda", "Benjelloun", "Colonel", "far_chef", "FAR"],
  ["u-far-ops-res", "s.lamrani", "Siham", "Lamrani", "Commandant", "far_operations", "SYNTH"],
  ["u-pct-chef-res", "a.ziani", "Anas", "Ziani", "Commandant", "pct_chef", "PCT"],
  ["u-pct-ops-res", "h.mernissi", "Hajar", "Mernissi", "Capitaine", "pct_operations", "OPS"],
];

/** Un responsable de démonstration par nature d'entité que le jeu ne tenait pas encore. */
const DEMO_RESPONSABLES: readonly (readonly [string, string, string, string, string, Role | readonly Role[], Assignments, string])[] = [
  ["u-resp-fh1", "n.zerouali", "Nadia", "Zerouali", "Médecin-Cdt", "resp_field_hospital", { field_hospital: "FH-1" }, "HMC"],
  ["u-resp-ab1", "r.tahiri", "Rachida", "Tahiri", "Capitaine", "resp_shelter", { shelter: "AB-01" }, "ABRI"],
  ["u-resp-m3", "j.bouzid", "Jamal", "Bouzid", "Médecin-Cne", "resp_morgue", { morgue: "M3" }, "MORGUE"],
  ["u-resp-mm1", "a.sefrioui", "Adil", "Sefrioui", "Capitaine", "resp_mobile_morgue", { morgue: "MM1" }, "MORTUAIRE"],
  // Un hôpital et son hôpital de campagne : elle passe de l'un à l'autre (ADR 0058).
  ["u-resp-h4", "l.bennis", "Loubna", "Bennis", "Médecin-Colonel", ["resp_hospital", "resp_field_hospital"], { hospital: "H4", field_hospital: "FH-2" }, "DUO"],
  ["u-resp-parc2", "e.saidi", "Elias", "Saidi", "Adjudant-chef", "resp_equipment", { equipment: "U2" }, "PARC"],
];

/** L'arme de chacun ; les comptes de la Protection civile, du corps préfectoral et le compte fondateur n'en ont pas. */
const DEMO_ARMES: Readonly<Record<string, Arme>> = {
  "a.berrami": "infanterie", "t.mansouri": "infanterie", "d.rami": "blindes", "b.haddad": "artillerie", "f.alaoui": "intendance",
  "m.kettani": "genie", "h.amrani": "gendarmerie", "z.lahlou": "transmissions", "y.sabri": "train", "p.casa": "infanterie",
  "r.benjelloun": "blindes", "s.lamrani": "transmissions", "a.ziani": "genie", "h.mernissi": "infanterie",
  "n.zerouali": "sante", "r.tahiri": "intendance", "j.bouzid": "sante", "a.sefrioui": "sante", "l.bennis": "sante", "e.saidi": "materiel", "s.moutaouakil": "sante",
};
/** Les premiers comptes de démonstration n'avaient qu'un grade abrégé et une initiale : l'ancien nom, puis prénom, nom, arme. */
const DEMO_ANCIENS: Readonly<Record<string, readonly [string, string, string, Arme]>> = {
  "h.alami": ["Cdt. H. Alami", "Hicham", "Alami", "transmissions"],
  "y.tazi": ["Cne. Y. Tazi", "Yassine", "Tazi", "infanterie"],
  "n.fassi": ["Lt. N. Fassi", "Nizar", "Fassi", "parachutistes"],
  "s.bennani": ["Cdt. S. Bennani", "Saad", "Bennani", "genie"],
  "r.idrissi": ["Cne. R. Idrissi", "Rayan", "Idrissi", "blindes"],
};
/** Un compte de démonstration d'avant l'arme ou le nom complet les reçoit ; ce qu'un administrateur a changé reste. */
const completer = (u: ManagedUser): ManagedUser => {
  const ancien = DEMO_ANCIENS[u.matricule];
  if (ancien && u.nom === ancien[0]) return { ...u, prenom: u.prenom ?? ancien[1], nom: ancien[2], arme: u.arme ?? ancien[3] };
  return u.arme === undefined && u.createdBy === "système" && DEMO_ARMES[u.matricule] ? { ...u, arme: DEMO_ARMES[u.matricule] } : u;
};

@Injectable()
export class UsersService implements ScopeResolver, OnModuleInit, OnApplicationShutdown {
  private readonly users: ManagedUser[] = ([
    // Compte fondateur : code initial remis hors-bande (voir `founderInitialCode`),
    // mot de passe personnel OBLIGATOIRE au 1er login — aucun passe-partout.
    { id: "u-benjelloun", matricule: "m.zraib", nom: "Zraib", prenom: "Mohammed", grade: "Commandant", roles: ["superadmin"], passwordChanged: false, tempPassword: DEV_FOUNDER_CODE, activatedByAdmin: true, disabled: false, online: false, builtin: true, createdBy: "système", createdAt: "2026-01-04T08:00:00Z", lastLogin: null },
    { id: "u-alami", matricule: "h.alami", nom: "Alami", prenom: "Hicham", arme: "transmissions", grade: "Commandant", roles: ["admin"], passwordChanged: true, password: "scrypt$16384$1s0JG1NuVeAEwerY1RQAqA==$c9dbS7Lbm7UDIC1n2ZXBL16ao/G+MFOuCLOK7d78liM=", tempPassword: null, activatedByAdmin: false, disabled: false, online: false, createdBy: "k.benjelloun", createdAt: "2026-02-11T09:20:00Z", lastLogin: "2026-07-13T18:40:00Z" },
    { id: "u-tazi", matricule: "y.tazi", nom: "Tazi", prenom: "Yassine", arme: "infanterie", grade: "Capitaine", roles: ["pct_operations"], passwordChanged: true, password: "scrypt$16384$ioFs7w2kCfzyNx6ducv+hg==$ZEtL9fePu5hyUcw/fTXxRytMHJE8rf0QlOIealBdb1Q=", tempPassword: null, activatedByAdmin: false, disabled: false, online: true, createdBy: "h.alami", createdAt: "2026-03-02T14:05:00Z", lastLogin: "2026-07-14T00:10:00Z" },
    { id: "u-fassi", matricule: "n.fassi", nom: "Fassi", prenom: "Nizar", arme: "parachutistes", grade: "Lieutenant", roles: ["resp_unit"], assignments: { unit: "U3" }, passwordChanged: false, tempPassword: "A7X2-K9D3", activatedByAdmin: false, disabled: false, online: false, createdBy: "h.alami", createdAt: "2026-07-12T11:30:00Z", lastLogin: null },
    { id: "u-bennani", matricule: "s.bennani", nom: "Bennani", prenom: "Saad", arme: "genie", grade: "Commandant", roles: ["pct_chef", "pct_operations", "resp_unit"], assignments: { unit: "U2" }, passwordChanged: false, tempPassword: "Q4M8-P2L6", activatedByAdmin: false, disabled: false, online: false, createdBy: "k.benjelloun", createdAt: "2026-07-13T16:45:00Z", lastLogin: null },
    { id: "u-idrissi", matricule: "r.idrissi", nom: "Idrissi", prenom: "Rayan", arme: "blindes", grade: "Capitaine", roles: ["strategic"], passwordChanged: false, tempPassword: "Z9C1-H5R7", activatedByAdmin: true, disabled: false, online: false, createdBy: "k.benjelloun", createdAt: "2026-07-10T10:15:00Z", lastLogin: null },

    // --- comptes de DÉMONSTRATION des portées (lot V-4) ---------------------
    // Sans eux, éprouver la doctrine de visibilité imposait de créer trois
    // comptes à la main à chaque installation neuve — assez fastidieux pour
    // qu'on finisse par ne plus l'éprouver du tout. Mots de passe temporaires :
    // le changement au premier login reste obligatoire, comme pour tout compte.
    { id: "u-wali-casa", matricule: "w.casa", nom: "Bennani", prenom: "Karim", roles: ["wali"], assignments: { region: "Casablanca-Settat" }, passwordChanged: false, tempPassword: "WALI-2026", activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-08-01T08:00:00Z", lastLogin: null },
    { id: "u-pa-casa", matricule: "p.casa", nom: "Sekkat", prenom: "Rachid", grade: "Colonel", roles: ["place_arme"], assignments: { region: "Casablanca-Settat" }, passwordChanged: false, tempPassword: "ZONE-2026", activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-08-01T08:00:00Z", lastLogin: null },
    // Trois incidents de Casablanca n'ont pas de PC FAR : son PC opérationnel les conduit (ADR 0063, 0064).
    { id: "u-pco-casa", matricule: "o.kadiri", nom: "Kadiri", prenom: "Othmane", grade: "Commissaire principal", roles: ["pco_operations"], assignments: { region: "Casablanca-Settat" }, passwordChanged: false, tempPassword: "PCO-2026", activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-12-31T08:00:00Z", lastLogin: null },
    { id: "u-wali-marrakech", matricule: "w.marrakech", nom: "Chafik", prenom: "Farid", roles: ["wali"], assignments: { region: DEMO_REGION }, passwordChanged: false, tempPassword: "WALI-2026", activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-12-31T08:00:00Z", lastLogin: null },
    // Le dispositif ORSEC (ADR 0040), un compte par cellule, armé autour du
    // séisme d'Al Haouz : le COIA a activé un PC FAR pour l'opération, le PC
    // tactique y est déployé sous ses ordres, le Ministère de l'Intérieur et le
    // PC opérationnel y collaborent. La chaîne se joue ainsi d'un bout à
    // l'autre. `y.tazi` et `s.bennani` restent NON déployés : ils montrent ce que
    // voit un poste tant qu'on ne lui a rien confié.
    ...DEMO_CELLULES.map(([id, matricule, prenom, nom, grade, role, code]): ManagedUser => ({
      id, matricule, nom, prenom, grade, roles: [role],
      ...(REGIONAL_ROLES.includes(role) ? { assignments: { region: DEMO_REGION } } : isDeployableRole(role) ? { assignments: { incident: DEMO_INCIDENT } } : {}),
      passwordChanged: false, tempPassword: `${code}-2026`, activatedByAdmin: true, disabled: false, online: false,
      createdBy: "système", createdAt: "2026-12-31T08:00:00Z", lastLogin: null,
    })),
    ...DEMO_RESERVE.map(([id, matricule, prenom, nom, grade, role, code]): ManagedUser => ({
      id, matricule, nom, prenom, grade, roles: [role],
      passwordChanged: false, tempPassword: `${code}-2026`, activatedByAdmin: true, disabled: false, online: false,
      createdBy: "système", createdAt: "2026-12-31T08:00:00Z", lastLogin: null,
    })),
    ...DEMO_RESPONSABLES.map(([id, matricule, prenom, nom, grade, role, assignments, code]): ManagedUser => ({
      id, matricule, nom, prenom, grade, roles: typeof role === "string" ? [role] : [...role], assignments,
      passwordChanged: false, tempPassword: `${code}-2026`, activatedByAdmin: true, disabled: false, online: false,
      createdBy: "système", createdAt: "2026-12-31T08:00:00Z", lastLogin: null,
    })),
    { id: "u-resp-h2", matricule: "s.moutaouakil", nom: "Moutaouakil", prenom: "Salma", grade: "Médecin-Cdt", roles: ["resp_hospital"], assignments: { hospital: "H2" }, passwordChanged: false, tempPassword: "HOSP-2026", activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-08-01T08:00:00Z", lastLogin: null },
  ] satisfies ManagedUser[]).map(completer);

  private roleFeatures = defaultRoleFeatures();
  /** Ouvertures de modules déjà portées par la matrice : une matrice neuve les a toutes. */
  private featureGrants: string[] = FEATURE_GRANTS.map((g) => g.id);

  /** Instant de la dernière requête authentifiée de chaque compte (par identifiant). État de session, jamais enregistré. */
  private readonly lastSeen = new Map<string, number>();

  private readonly log = new Logger("Comptes");
  private readonly production = (process.env.NODE_ENV ?? "development") === "production";
  /** Écritures en base, chaînées et regroupées (absentes sans base). */
  private readonly writer?: SerialWriter<IamSnapshot>;

  /**
   * `store` : le registre en PostgreSQL (DB_DRIVER=postgres). Absent, le
   * registre vit dans l'instantané JSON `iam.json`, relu ici même.
   */
  constructor(@Optional() @Inject(IAM_STORE) private readonly store?: IamStore) {
    if (store) {
      this.writer = new SerialWriter<IamSnapshot>(
        () => structuredClone({ users: this.users, roleFeatures: this.roleFeatures, featureGrants: this.featureGrants }),
        (snapshot) => store.save(snapshot),
        (e) => this.log.error(`Registre des comptes NON enregistré en base : ${e.message}`),
      );
    }
    // EN PRODUCTION, la station ne naît qu'avec le compte fondateur, et son
    // code initial n'est écrit nulle part dans le code source (voir
    // `founderInitialCode`). Les comptes de démonstration — dont deux
    // administrateurs au mot de passe connu de quiconque a lu le dépôt — ne
    // sont semés qu'en développement et en test, ou sur demande explicite
    // (SEED_DEMO_ACCOUNTS=on, pour une station de démonstration).
    if (this.production) {
      if ((process.env.SEED_DEMO_ACCOUNTS ?? "").trim().toLowerCase() !== "on") {
        this.users.splice(0, this.users.length, ...this.users.filter((u) => u.id === FOUNDER_ID));
      }
      // Code tiré plus bas, une fois le registre disque relu : seulement si le
      // fondateur est réellement semé (station neuve), pas à chaque démarrage.
      const founder = this.users.find((u) => u.id === FOUNDER_ID);
      if (founder) founder.tempPassword = "";
    }

    // Sans base : le registre se relit tout de suite depuis l'instantané disque,
    // afin que le mot de passe fondateur (et tous les comptes) SURVIVE aux
    // redémarrages. Voir common/dev-store. (Réinitialiser : supprimer le dossier
    // .dev-data.) Avec la base, la lecture attend `onModuleInit`.
    if (!this.store) this.restore(loadDevState<Partial<IamSnapshot>>("iam", {}));
  }

  /**
   * Registre en base : relu avant que l'API ne serve sa première requête.
   *
   * Base VIDE et instantané `iam.json` présent : c'est le premier démarrage
   * après le passage à PostgreSQL. Les comptes du fichier sont repris tels
   * quels (mots de passe, codes, affectations) puis écrits en base ; le fichier
   * n'est plus touché et reste sur le disque comme copie de sûreté.
   */
  async onModuleInit(): Promise<void> {
    if (!this.store) return;
    const enBase = await this.store.load();
    if (enBase) {
      this.restore(enBase);
      return;
    }
    const fichier = loadDevState<Partial<IamSnapshot>>("iam", {});
    const repris = (fichier.users?.length ?? 0) > 0;
    this.restore(fichier, true);
    await this.flushed();
    this.log.log(
      repris
        ? `Registre des comptes repris de iam.json vers PostgreSQL (${this.users.length} comptes) ; le fichier est gardé comme copie de sûreté.`
        : `Registre des comptes créé en PostgreSQL (${this.users.length} comptes).`,
    );
  }

  /** Arrêt propre : la dernière écriture en base se termine avant la sortie. */
  async onApplicationShutdown(): Promise<void> {
    await this.flushed();
  }

  /** Attend la fin des écritures en cours (tests, arrêt). */
  flushed(): Promise<void> {
    return this.writer?.flushed() ?? Promise.resolve();
  }

  /**
   * Applique un registre relu (instantané ou base) sur le jeu semé : rôles
   * hérités migrés, mots de passe en clair hachés, comptes du seed ajoutés,
   * code initial du fondateur tiré pour une station neuve.
   *
   * `save` force l'écriture (premier remplissage de la base).
   */
  private restore(snap: Partial<IamSnapshot>, save = false): void {
    let migratedPasswords = false;
    let migratedRoles = false;
    if (snap.users && snap.users.length > 0) {
      // `online` est un état de session : on repart déconnecté après un restart.
      // Les rôles HÉRITÉS (avant la refonte de l'organisation) sont migrés vers
      // leur rôle de reprise (LEGACY_ROLE_MAP) — aucun compte n'est invalidé.
      const migrate = (roles: string[]): Role[] => {
        if (roles.some((r) => !isRole(r))) migratedRoles = true;
        const out = roles.map((r) => (isRole(r) ? r : LEGACY_ROLE_MAP[r] ?? "resp_unit"));
        return [...new Set(out)];
      };
      const seeded = [...this.users];
      this.users.splice(0, this.users.length, ...snap.users.map((u) => completer({ ...u, roles: migrate(u.roles), online: false })));

      // Mots de passe encore EN CLAIR (instantané écrit avant le hachage) :
      // remplacés par leur empreinte, puis l'instantané est réécrit plus bas.
      for (const u of this.users) {
        if (u.password && !isPasswordHash(u.password)) {
          u.password = hashPassword(u.password);
          migratedPasswords = true;
        }
      }

      // Comptes du seed ABSENTS du disque : ajoutés, jamais substitués.
      //
      // Le registre disque fait autorité — un compte modifié, désactivé ou
      // supprimé le reste. Mais un compte AJOUTÉ au seed (les comptes de
      // démonstration des portées, lot V-4) n'apparaîtrait jamais sur une
      // installation existante, et il faudrait le recréer à la main sur chaque
      // poste. L'ajout est purement additif : rien n'est écrasé, rien n'est
      // ressuscité — un matricule déjà connu du disque est laissé tel quel.
      const known = new Set(this.users.map((u) => u.matricule.toLowerCase()));
      for (const u of seeded) {
        if (!known.has(u.matricule.toLowerCase())) this.users.push({ ...u });
      }
      // Le compte fondateur reprend l'identité par défaut si elle n'a jamais été
      // renseignée (registre créé avant l'ajout du prénom). Le mot de passe et
      // l'historique du compte sont conservés. Aucun numéro de téléphone n'est
      // semé : c'est une donnée personnelle, que le titulaire saisit lui-même.
      const founder = this.users.find((u) => u.id === FOUNDER_ID);
      if (founder && !founder.prenom) {
        founder.matricule = "m.zraib";
        founder.nom = "Zraib";
        founder.prenom = "Mohammed";
        founder.grade = "Commandant";
      }
    }
    // Matrice enregistrée : les réglages du Super Administrateur sont gardés
    // pour les rôles qui existent toujours ; un rôle apparu depuis (les cellules
    // ORSEC, ADR 0040) part de ses défauts, un rôle disparu s'en va.
    let grantedFeatures = false;
    if (snap.roleFeatures) {
      const saved = snap.roleFeatures;
      const known = ROLES.filter((r) => r in saved);
      this.roleFeatures = { ...defaultRoleFeatures(), ...Object.fromEntries(known.map((r) => [r, saved[r]])) };
      if (known.length < ROLES.length) grantedFeatures = true;
      // Modules ouverts à un rôle depuis l'enregistrement de cette matrice :
      // la case s'ouvre une fois, puis le choix du Super Administrateur prime.
      const applied = new Set(snap.featureGrants ?? []);
      for (const g of FEATURE_GRANTS) {
        if (applied.has(g.id)) continue;
        this.roleFeatures[g.role] = { ...this.roleFeatures[g.role], [g.feature]: true };
        applied.add(g.id);
        grantedFeatures = true;
      }
      this.featureGrants = [...applied];
    }
    const unsetFounder = this.users.find((u) => u.id === FOUNDER_ID && !u.passwordChanged && u.tempPassword === "");
    if (unsetFounder) unsetFounder.tempPassword = founderInitialCode();
    // Codes provisoires encore en clair (semis, registre écrit avant le
    // scellement) : scellés avant toute écriture, en base comme en fichier.
    let sealedCodes = false;
    for (const u of this.users) {
      if (u.tempPassword && !isSealedCode(u.tempPassword)) {
        u.tempPassword = sealCode(u.tempPassword);
        sealedCodes = true;
      }
    }
    if (migratedPasswords || migratedRoles || unsetFounder || sealedCodes || grantedFeatures || save) this.persist();
    if (this.production) this.warnDefaultCredentials();
  }

  /**
   * Station de production : signale chaque compte encore ouvert par un secret
   * PUBLIÉ dans le code source (code de démonstration, mot de passe « argos »).
   * Le compte n'est pas bloqué — ce serait verrouiller l'exploitant hors de sa
   * propre station — mais le journal le dit à chaque démarrage, jusqu'à ce
   * qu'il soit changé ou désactivé.
   */
  private warnDefaultCredentials(): void {
    const exposed = this.users.filter((u) => {
      if (u.disabled) return false;
      if (!u.passwordChanged) {
        const code = openCode(u.tempPassword);
        return !!code && PUBLISHED_CODES.has(code);
      }
      return DEMO_PASSWORD_ACCOUNTS.has(u.matricule.toLowerCase()) && verifyPassword(DEMO_PASSWORD, u.password);
    });
    if (exposed.length === 0) return;
    this.log.warn(
      `Comptes ouverts par un secret publié dans le code source : ${exposed.map((u) => u.matricule).join(", ")}. ` +
        "Changez leur mot de passe, régénérez leur code ou désactivez-les dans Gestion des utilisateurs.",
    );
  }

  /**
   * Enregistre le registre : en base s'il y en a une, sinon dans l'instantané
   * JSON (débounce dans dev-store ; no-op hors dev).
   *
   * En base, les écritures sont chaînées et regroupées : un changement survenu
   * pendant une écriture en programme UNE suivante, qui prend l'état le plus
   * récent. Une écriture qui échoue est journalisée ; la suivante réécrit tout
   * le registre, donc rien ne reste en retard au-delà du prochain changement.
   */
  private persist(): void {
    if (this.writer) this.writer.schedule();
    else saveDevState("iam", { users: this.users, roleFeatures: this.roleFeatures, featureGrants: this.featureGrants });
  }


  // --- exercice (ADR 0060) ---------------------------------------------------

  /** Le registre remis à un exercice : qui, quel rôle, quelle entité. Ni mot de passe, ni code. */
  registryForExercise(): IamSnapshot {
    const users = this.users.map(({ password: _password, resetRequestedAt: _asked, ...u }) => ({ ...u, tempPassword: null, passwordChanged: true, online: false }));
    return structuredClone({ users, roleFeatures: this.roleFeatures, featureGrants: this.featureGrants });
  }

  /** Côté exercice : les comptes de la station remplacent ceux d'hier. La présence du moment reste. */
  adopt(registry: Partial<IamSnapshot>): void {
    if (!Array.isArray(registry.users) || registry.users.length === 0) return;
    const online = new Set(this.users.filter((u) => u.online).map((u) => u.id));
    this.users.splice(0, this.users.length, ...registry.users.map((u) => ({ ...u, online: online.has(u.id) })));
    if (registry.roleFeatures) this.roleFeatures = registry.roleFeatures;
    if (registry.featureGrants) this.featureGrants = registry.featureGrants;
    this.persist();
  }

  // --- lecture -------------------------------------------------------------

  /**
   * Registre visible par l'appelant. Un compte Super Administrateur est
   * INVISIBLE à tout autre rôle : le filtrage est fait ici, côté serveur, et
   * non à l'affichage — masquer une ligne dans l'IHM n'est pas un contrôle.
   */
  list(viewer: Role = "superadmin"): ManagedUserPublic[] {
    return this.users.filter((u) => this.isVisibleTo(viewer, u)).map((u) => this.publicOf(u));
  }

  /** Projection publique d'un compte, avec sa présence du moment. */
  private publicOf(u: ManagedUser): ManagedUserPublic {
    return toPublic(u, this.isOnline(u));
  }

  /**
   * Le compte est-il en ligne ? Il a ouvert une session, ne l'a pas fermée,
   * n'est pas suspendu, et une requête authentifiée a été servie pour lui dans
   * les `PRESENCE_WINDOW_MS` dernières millisecondes.
   */
  private isOnline(u: ManagedUser, now = Date.now()): boolean {
    if (!u.online || u.disabled) return false;
    const seen = this.lastSeen.get(u.id);
    return seen !== undefined && now - seen < PRESENCE_WINDOW_MS;
  }

  /**
   * Preuve de vie : une requête authentifiée vient d'être servie pour ce
   * compte. Elle entretient la présence d'une session ouverte ; elle n'en
   * ouvre pas une (seule la connexion le fait).
   */
  noteActivity(matricule: string, now = Date.now()): void {
    const u = this.byMatricule(matricule);
    if (u) this.lastSeen.set(u.id, now);
  }

  /** Le compte `target` est-il visible par un porteur du rôle `viewer` ? */
  private isVisibleTo(viewer: Role, target: ManagedUser): boolean {
    return viewer === "superadmin" || !target.roles.includes("superadmin");
  }

  private find(id: string): ManagedUser {
    const u = this.users.find((x) => x.id === id);
    if (!u) throw new NotFoundException(`Utilisateur inconnu : ${id}`);
    return u;
  }

  /**
   * Résout un compte pour un appelant donné. Un Super Administrateur est
   * introuvable (404) pour les autres rôles — répondre 403 révélerait son
   * existence.
   */
  private findVisible(viewer: Role, id: string): ManagedUser {
    const u = this.find(id);
    if (!this.isVisibleTo(viewer, u)) throw new NotFoundException(`Utilisateur inconnu : ${id}`);
    return u;
  }

  // --- règles d'attribution / de gestion -----------------------------------

  private validateRoles(creator: Role, roles: Role[]): void {
    if (!roles || roles.length === 0) throw new BadRequestException("Au moins un rôle est requis.");
    const allowed = assignableRoles(creator);
    const illegal = roles.filter((r) => !allowed.includes(r));
    if (illegal.length > 0) {
      throw new ForbiddenException(`Rôle(s) non attribuable(s) par ${creator} : ${illegal.join(", ")}`);
    }
    // Tenir deux entités, un hôpital et son hôpital de campagne, n'est pas cumuler deux fonctions (ADR 0058).
    if (!canAssignMultipleRoles(creator) && roles.length > 1 && !holdsTwoEntities(roles)) {
      throw new BadRequestException("Un Administrateur attribue un seul rôle, ou deux rôles de responsable d'entité.");
    }
  }

  /** Un acteur peut-il gérer (modifier/supprimer) ce compte cible ? */
  private assertManageable(actorRole: Role, target: ManagedUser): void {
    if (target.builtin) throw new ForbiddenException("Compte système protégé.");
    if (actorRole === "superadmin") return;
    const allowed = assignableRoles(actorRole);
    if (!target.roles.every((r) => allowed.includes(r))) {
      throw new ForbiddenException("Un Administrateur ne peut pas gérer un compte privilégié.");
    }
  }

  /**
   * Valide le rattachement ABAC : chaque rôle `resp_*` doit se voir affecter
   * une entité, et aucune affectation ne peut porter sur une nature que les
   * rôles du compte ne couvrent pas (pas de portée orpheline).
   */
  private normalizeAssignments(
    roles: readonly Role[],
    input: Assignments | undefined,
    /**
     * `true` quand l'appelant a explicitement fourni des affectations : une clé
     * hors périmètre est alors une erreur de saisie. `false` quand on reprend
     * l'état existant du compte : les affectations devenues orphelines (rôle
     * retiré) sont simplement PURGÉES, sans faire échouer la modification.
     */
    explicit: boolean,
  ): Assignments | undefined {
    const needed = requiredAssignments(roles);
    const allowedScopes = scopeKeysOf(roles);
    const provided = input ?? {};

    if (explicit) {
      // Ne considérer que les clés RÉELLEMENT renseignées : désérialisé depuis
      // le DTO, l'objet porte toutes les natures, la plupart à `undefined`.
      for (const [key, value] of Object.entries(provided)) {
        if (value === undefined || value === null || String(value).trim() === "") continue;
        if (key === "second") continue; // vérifiée plus bas, avec la première
        // Périmètre (région / ville / incident) : autorisé si un rôle du compte
        // le porte. Un chef de PC tactique n'a pas de région, un wali n'a pas d'incident.
        if (isScopeKey(key)) {
          if (!allowedScopes.includes(key)) {
            throw new BadRequestException(
              `Rattachement « ${SCOPE_LABELS[key]} » impossible : aucun rôle du compte n'en relève.`,
            );
          }
          continue;
        }
        if (!isResponsibilityKind(key)) {
          throw new BadRequestException(`Nature de responsabilité inconnue : ${key}`);
        }
        if (!needed.includes(key)) {
          throw new BadRequestException(
            `Affectation « ${RESPONSIBILITY_LABELS[key]} » impossible : aucun rôle du compte n'en est responsable.`,
          );
        }
      }
    }

    const out: Assignments = {};
    for (const kind of needed) {
      const id = provided[kind]?.trim();
      if (!id) {
        throw new BadRequestException(
          `Le rôle « responsable ${RESPONSIBILITY_LABELS[kind].toLowerCase()} » exige d'affecter une entité.`,
        );
      }
      out[kind] = id;
    }
    const second = this.normalizeSecond(roles, provided.second, out, explicit);
    if (second) out.second = second;

    // Les périmètres sont reportés au même titre que les entités : les omettre
    // ici les effacerait silencieusement à chaque modification du compte.
    const mandatory = mandatoryScopeKeysOf(roles);
    for (const key of allowedScopes) {
      const value = provided[key]?.trim();
      if (value) {
        out[key] = value;
      } else if (mandatory.includes(key)) {
        throw new BadRequestException(
          `Le rattachement « ${SCOPE_LABELS[key]} » est exigé par les rôles de ce compte.`,
        );
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  /**
   * La deuxième entité d'une même nature. Elle est exigée quand deux rôles se
   * partagent la nature (morgue fixe et morgue mobile), facultative sinon.
   */
  private normalizeSecond(roles: readonly Role[], input: Assignments["second"], first: Assignments, explicit: boolean): Assignments["second"] {
    const id = input?.id?.trim();
    const shared = requiredAssignments(roles).find((kind) => roles.filter((r) => ROLE_RESPONSIBILITY[r] === kind).length > 1);
    if (!input || !id) {
      if (shared) throw new BadRequestException(`Deux rôles tiennent une entité « ${RESPONSIBILITY_LABELS[shared]} » : affectez-en une à chacun.`);
      return undefined;
    }
    const kind = ROLE_RESPONSIBILITY[input.role];
    if (!kind || !roles.includes(input.role)) {
      if (explicit) throw new BadRequestException("Deuxième entité impossible : aucun rôle du compte n'en est responsable.");
      return undefined;
    }
    if (first[kind] === id) throw new BadRequestException("La deuxième entité doit être différente de la première.");
    if (requiredAssignments(roles).length > 1) throw new BadRequestException("Un responsable tient deux entités au plus.");
    return { role: input.role, id };
  }

  /**
   * Une région n'a qu'UN wali et qu'UN commandant de place d'armes. Un second
   * titulaire n'est pas une nuance mais une erreur de saisie : le compte est
   * refusé, avec le nom du titulaire en place pour que l'administrateur sache
   * qui déloger s'il le faut vraiment. `exceptId` exclut le compte en cours de
   * modification — se réaffecter à sa propre région n'est pas un doublon.
   */
  private assertUniqueOnRegion(roles: readonly Role[], assignments: Assignments | undefined, exceptId?: string): void {
    const region = assignments?.region;
    if (!region) return;
    for (const role of UNIQUE_PER_REGION_ROLES) {
      if (!roles.includes(role)) continue;
      const titulaire = this.users.find(
        (u) => u.id !== exceptId && !u.disabled && u.roles.includes(role) && u.assignments?.region === region,
      );
      if (titulaire) {
        throw new ConflictException(
          `La région « ${region} » a déjà un ${ROLE_LABELS[role]} : ${leadLabel({ nom: displayName(titulaire), grade: rankTitle(titulaire) })} (${titulaire.matricule}).`,
        );
      }
    }
  }

  /**
   * Une autorité civile n'a pas de grade militaire. Le refuser à l'écriture
   * vaut mieux que l'afficher : « Colonel » devant le nom d'un wali serait une
   * information fausse sur un poste de commandement.
   */
  private assertCivilHasNoGrade(roles: readonly Role[], grade: string | undefined): void {
    if (!grade?.trim()) return;
    const civil = CIVIL_ROLES.find((r) => roles.includes(r));
    if (civil) {
      throw new BadRequestException(`Un ${ROLE_LABELS[civil]} est une autorité civile : il ne porte pas de grade militaire.`);
    }
  }

  /** Vérifie qu'une entité affectée existe — inscrit par le domaine, que ce registre ne connaît pas. */
  private entityCheck?: (kind: ResponsibilityKind, id: string, morgueKind?: "fixed" | "mobile") => string | undefined;

  registerEntityCheck(fn: NonNullable<UsersService["entityCheck"]>): void {
    this.entityCheck = fn;
  }

  private assertEntitiesExist(roles: readonly Role[], assignments: Assignments | undefined): void {
    if (!this.entityCheck || !assignments) return;
    for (const { role, kind, id } of chargesOf(roles, assignments)) {
      const missing = this.entityCheck(kind, id, MORGUE_TYPE_OF_ROLE[role]);
      if (missing) throw new BadRequestException(missing);
    }
  }

  // --- écriture ------------------------------------------------------------

  create(
    creator: Role,
    actorUsername: string,
    input: { matricule: string; nom: string; prenom?: string; phone?: string; grade?: string; arme?: Arme; roles: Role[]; assignments?: Assignments },
  ): CreatedAccount {
    this.validateRoles(creator, input.roles);
    const assignments = this.normalizeAssignments(input.roles, input.assignments, input.assignments !== undefined);
    this.assertEntitiesExist(input.roles, assignments);
    this.assertCivilHasNoGrade(input.roles, input.grade);
    assertCivilHasNoArme(input.roles, input.arme);
    this.assertUniqueOnRegion(input.roles, assignments);
    const matricule = input.matricule.trim();
    if (this.users.some((u) => u.matricule.toLowerCase() === matricule.toLowerCase())) {
      throw new ConflictException("Ce matricule existe déjà.");
    }
    const tempPassword = generateTempPassword();
    const user: ManagedUser = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      matricule,
      nom: input.nom.trim(),
      prenom: input.prenom?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      grade: input.grade?.trim() || undefined,
      ...(input.arme ? { arme: input.arme } : {}),
      roles: input.roles,
      assignments,
      passwordChanged: false,
      tempPassword: sealCode(tempPassword),
      activatedByAdmin: false,
      disabled: false,
      online: false,
      createdBy: actorUsername,
      createdAt: new Date().toISOString(),
      lastLogin: null,
    };
    this.users.unshift(user);
    this.persist();
    return { user: this.publicOf(user), tempPassword };
  }

  update(
    actorRole: Role,
    id: string,
    patch: { matricule?: string; nom?: string; prenom?: string; phone?: string; grade?: string; arme?: Arme | ""; roles?: Role[]; assignments?: Assignments },
  ): ManagedUserPublic {
    const u = this.findVisible(actorRole, id);
    this.assertManageable(actorRole, u);
    if (patch.roles !== undefined) this.validateRoles(actorRole, patch.roles);
    const roles = patch.roles ?? u.roles;
    // Le rattachement est revalidé dès que les rôles OU les affectations
    // changent : passer un compte à « Responsable Hôpital » sans lui affecter
    // d'établissement doit échouer, et retirer le rôle doit purger la portée.
    if (patch.roles !== undefined || patch.assignments !== undefined) {
      const assignments = this.normalizeAssignments(
        roles,
        patch.assignments ?? keptBy(roles, u.roles, u.assignments),
        patch.assignments !== undefined,
      );
      if (patch.assignments !== undefined) this.assertEntitiesExist(roles, assignments);
      this.assertUniqueOnRegion(roles, assignments, u.id);
      // Tout est vérifié : le compte ne change qu'à partir d'ici, en entier.
      u.roles = [...roles];
      u.assignments = assignments;
    }
    this.assertCivilHasNoGrade(u.roles, patch.grade !== undefined ? patch.grade : u.grade);
    assertCivilHasNoArme(u.roles, patch.arme !== undefined ? patch.arme : (u.arme ?? undefined));
    // Le nom d'utilisateur (identifiant de connexion) n'est modifiable que par
    // le Super Administrateur, et doit rester unique.
    if (patch.matricule !== undefined && patch.matricule.trim() !== u.matricule) {
      if (actorRole !== "superadmin") throw new ForbiddenException("Seul le Super Administrateur peut modifier le nom d'utilisateur.");
      const next = patch.matricule.trim();
      if (!next) throw new BadRequestException("Nom d'utilisateur requis.");
      if (this.users.some((x) => x.id !== u.id && x.matricule.toLowerCase() === next.toLowerCase())) {
        throw new ConflictException("Ce nom d'utilisateur existe déjà.");
      }
      u.matricule = next;
    }
    if (patch.nom !== undefined) u.nom = patch.nom.trim();
    if (patch.prenom !== undefined) u.prenom = patch.prenom.trim() || undefined;
    if (patch.phone !== undefined) u.phone = patch.phone.trim() || undefined;
    if (patch.grade !== undefined) u.grade = patch.grade.trim() || undefined;
    if (patch.arme !== undefined) u.arme = patch.arme || null;
    this.persist();
    return this.publicOf(u);
  }

  remove(actorRole: Role, actorUsername: string, id: string): void {
    const u = this.findVisible(actorRole, id);
    this.assertManageable(actorRole, u);
    if (u.matricule === actorUsername) throw new ForbiddenException("Impossible de supprimer son propre compte.");
    const idx = this.users.findIndex((x) => x.id === id);
    this.users.splice(idx, 1);
    // Le compte quitte le registre, donc la présence : rien ne reste de sa session.
    this.lastSeen.delete(u.id);
    this.persist();
  }

  /**
   * Activation forcée / suspension. Un Administrateur peut DÉSACTIVER un compte
   * (matrice : M sur Utilisateurs) mais jamais le supprimer — et un compte
   * Super Administrateur lui reste introuvable. Un compte suspendu sort de la
   * présence : il ne se reconnectera pas, il n'est donc plus « en ligne ».
   */
  setActive(actorRole: Role, id: string, active: boolean): ManagedUserPublic {
    const u = this.findVisible(actorRole, id);
    if (u.builtin) throw new ForbiddenException("Compte système protégé.");
    if (active) {
      u.activatedByAdmin = true;
      u.disabled = false;
    } else {
      u.disabled = true;
      u.online = false;
    }
    this.persist();
    return this.publicOf(u);
  }

  resetCode(actorRole: Role, id: string): { tempPassword: string } {
    const u = this.findVisible(actorRole, id);
    this.assertManageable(actorRole, u);
    const tempPassword = generateTempPassword();
    u.tempPassword = sealCode(tempPassword);
    u.passwordChanged = false;
    u.password = undefined;
    u.disabled = false;
    // La demande d'aide est SERVIE : c'est ce geste-ci qu'elle attendait.
    u.resetRequestedAt = null;
    this.persist();
    return { tempPassword };
  }

  /**
   * Les administrateurs à prévenir d'une demande concernant `target` : ceux
   * qui pourraient y RÉPONDRE. Un Administrateur ne gère pas un compte
   * privilégié (`assertManageable`) — le prévenir d'une demande qu'il ne peut
   * pas servir ne ferait que lui révéler un compte qu'il ne doit pas voir. Un
   * compte suspendu ne reçoit rien, et personne n'est prévenu de sa propre
   * demande.
   */
  listAdminsFor(target: ManagedUser): ManagedUser[] {
    const privileged = target.roles.some((r) => r === "superadmin" || r === "admin");
    return this.users.filter(
      (u) =>
        !u.disabled &&
        u.id !== target.id &&
        (u.roles.includes("superadmin") || (!privileged && u.roles.includes("admin"))),
    );
  }

  /**
   * « Mot de passe oublié », depuis l'écran de connexion — SANS session.
   *
   * Pose la demande sur le compte et le rend, pour que l'appelant prévienne
   * l'administration. Rend `null` — et l'appelant répond EXACTEMENT comme si
   * la demande était prise — quand le compte est inconnu, suspendu, ou qu'une
   * demande est déjà en attente : l'écran de connexion n'est pas un annuaire,
   * et une demande répétée ne doit pas marteler la cloche des administrateurs.
   * Le compte système n'a pas d'administrateur au-dessus de lui : son code se
   * remet hors-bande, comme à l'installation.
   */
  requestPasswordReset(matricule: string): ManagedUser | null {
    const u = this.byMatricule(matricule);
    if (!u || u.disabled || u.builtin || u.resetRequestedAt) return null;
    u.resetRequestedAt = new Date().toISOString();
    this.persist();
    return u;
  }

  /**
   * Révèle le code temporaire (contrôleur : iam:users:read → Admin/Super Admin).
   * Un Admin ne peut pas lire le code d'un compte privilégié ; le code du compte
   * système n'est jamais révélé par l'API (remis hors-bande).
   */
  revealCode(actorRole: Role, id: string): { tempPassword: string | null } {
    const u = this.findVisible(actorRole, id);
    if (u.builtin) throw new ForbiddenException("Code du compte système non consultable.");
    if (actorRole !== "superadmin" && u.roles.some((r) => r === "superadmin" || r === "admin")) {
      throw new ForbiddenException("Code d'un compte privilégié réservé au Super Admin.");
    }
    return { tempPassword: !u.passwordChanged ? openCode(u.tempPassword) : null };
  }

  // --- matrice rôle → fonctionnalités --------------------------------------

  getRoleFeatures(): RoleFeatures {
    return this.roleFeatures;
  }

  setRoleFeature(role: Role, feature: string, enabled: boolean): RoleFeatureSet {
    if (!(MODULE_FEATURES as readonly string[]).includes(feature)) {
      throw new BadRequestException(`Fonctionnalité inconnue : ${feature}`);
    }
    if (role === "superadmin" || role === "admin") {
      throw new ForbiddenException("Les rôles superadmin/admin ont un accès total verrouillé.");
    }
    this.roleFeatures[role] = { ...this.roleFeatures[role], [feature]: enabled };
    this.persist();
    return this.roleFeatures[role];
  }

  // --- déploiement sur incident (lot V-2) ----------------------------------
  //
  // Écriture ÉTROITE, volontairement distincte de `update()` : déployer n'est pas
  // administrer un compte. `update()` exige d'être admin (`assertManageable`),
  // alors qu'un chef de PC tactique — qui n'a aucun droit sur les comptes — doit pouvoir armer
  // SON opération. Le contrôle d'accès du geste vit donc sur la route
  // (`incidents:update` + visibilité de l'incident), pas ici.

  /**
   * Pose ou retire l'incident de déploiement d'un compte.
   *
   * Passe par `normalizeAssignments` plutôt que d'écrire le champ directement :
   * c'est lui qui tient les invariants. Un compte dont aucun rôle ne relève d'un
   * incident sera donc refusé ici même, sans que l'appelant ait à y penser.
   *
   * UN SEUL incident à la fois : poser une nouvelle affectation REMPLACE la
   * précédente. L'ancienne valeur est renvoyée pour que l'appelant puisse la
   * tracer — un retrait implicite qui ne laisserait pas de trace serait le
   * genre de chose qu'on ne découvre qu'après coup.
   */
  setDeployment(matricule: string, incidentId: string | null): { user: ManagedUser; previous: string | null } {
    const u = this.byMatricule(matricule);
    if (!u) throw new NotFoundException(`Compte inconnu : ${matricule}`);
    const previous = u.assignments?.incident ?? null;
    const next: Assignments = { ...(u.assignments ?? {}) };
    if (incidentId) next.incident = incidentId;
    else delete next.incident;
    u.assignments = this.normalizeAssignments(u.roles, next, true);
    this.persist();
    return { user: u, previous };
  }

  /**
   * Comptes actuellement déployés sur cet incident.
   *
   * `viewer` n'est PAS décoratif : la règle « un compte Super Administrateur est
   * invisible à tout autre rôle » vaut ici comme partout ailleurs. Un superadmin
   * cumulant un rôle déployable (le cas du compte de service) apparaîtrait
   * autrement dans la fiche d'incident de n'importe quel chef de PC.
   */
  listDeployedOn(incidentId: string, viewer: Role = "superadmin"): ManagedUserPublic[] {
    return this.users
      .filter((u) => u.assignments?.incident === incidentId && this.isVisibleTo(viewer, u))
      .map((u) => this.publicOf(u));
  }

  /**
   * Qui tient quoi, vu par `viewer` : un titulaire par entité affectée et un
   * par poste déployé sur un incident. Un compte suspendu ne tient rien ; un
   * superadmin cumulant un rôle n'apparaît qu'à un superadmin, comme partout.
   * Le rôle porté est celui qui donne la charge (`resp_unit` pour une unité),
   * pas le premier de la liste.
   */
  listResponsibles(viewer: Role = "superadmin"): Responsible[] {
    const out: Responsible[] = [];
    for (const u of this.users) {
      if (u.disabled || !this.isVisibleTo(viewer, u)) continue;
      const a = u.assignments;
      if (!a) continue;
      const base = { matricule: u.matricule, nom: displayName(u), grade: rankTitle(u) };
      for (const { kind, id, role } of chargesOf(u.roles, a)) out.push({ kind, entityId: id, role, ...base });
      if (a.incident) {
        for (const role of u.roles.filter(isDeployableRole)) out.push({ kind: "incident", entityId: a.incident, role, ...base });
      }
    }
    return out;
  }

  /** Comptes actifs tenant ce rôle, où qu'ils soient — le COIA, prévenu de toute déclaration. */
  listByRole(role: Role): ManagedUser[] {
    return this.users.filter((u) => !u.disabled && u.roles.includes(role));
  }

  /** Matricules de tous les comptes en service. */
  everyone(): string[] {
    return this.users.filter((u) => !u.disabled).map((u) => u.matricule);
  }

  /** Matricules des comptes actifs qui répondent de cette entité. */
  holdersOf(kind: ResponsibilityKind, id: string): string[] {
    return this.users.filter((u) => !u.disabled && holdsEntity(u.roles, u.assignments, kind, id)).map((u) => u.matricule);
  }

  /**
   * Un compte EN SERVICE répond-il pour cette entité ? Un responsable désigné qui
   * n'a jamais ouvert sa session ne répond à rien : d'ici là, sa réponse se prend
   * par radio. Cela ne donne ses droits à personne : valider un corps ou tenir le
   * tri de son hôpital de campagne lui reste réservé dès qu'il est désigné
   * (`holdersOf`).
   */
  answers(kind: ResponsibilityKind, id: string): boolean {
    return this.users.some((u) => userActive(u) && holdsEntity(u.roles, u.assignments, kind, id));
  }

  /** Comptes actifs tenant l'un de ces rôles SUR cette région — les autorités à prévenir. */
  listByRegion(region: string, roles: readonly Role[]): ManagedUser[] {
    return this.users.filter((u) => !u.disabled && u.assignments?.region === region && u.roles.some((r) => roles.includes(r)));
  }

  /**
   * Les comptes qu'on peut désigner responsable d'une capacité (ADR 0035) :
   * tous les comptes non suspendus visibles du lecteur, y compris ceux qui
   * n'ont pas encore ouvert leur session — on désigne souvent le commandant
   * d'une unité le jour où l'on crée son compte. Projection réduite, la même
   * que l'annuaire : matricule, nom, grade, rôles.
   */
  leadCandidates(viewer: Role = "superadmin"): LeadCandidate[] {
    return this.users
      .filter((u) => !u.disabled && this.isVisibleTo(viewer, u))
      .map((u) => identityOf(u))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }

  /** Un compte non suspendu, par son matricule (casse indifférente) — `undefined` sinon. */
  leadIdentity(matricule: string): LeadCandidate | undefined {
    const u = this.byMatricule(matricule);
    if (!u || u.disabled) return undefined;
    return identityOf(u);
  }

  /** Comptes occupant un poste déployable — les candidats au déploiement. */
  listDeployable(viewer: Role = "superadmin"): ManagedUserPublic[] {
    return this.users
      .filter((u) => u.roles.some(isDeployableRole) && this.isVisibleTo(viewer, u))
      .map((u) => this.publicOf(u));
  }

  // --- cycle de vie / authentification -------------------------------------

  private byMatricule(matricule: string): ManagedUser | undefined {
    return this.users.find((x) => x.matricule.toLowerCase() === matricule.trim().toLowerCase());
  }

  /**
   * Vérifie les identifiants d'un compte géré (code temporaire ou mot de passe).
   * Retourne l'état du cycle de vie ; null si l'authentification échoue.
   */
  authenticate(matricule: string, password: string): { user: ManagedUser; mustChangePassword: boolean; mustChooseRole: boolean } | null {
    const u = this.byMatricule(matricule);
    if (!u) return null;
    if (u.disabled) return null; // compte suspendu : connexion refusée
    // Strictement le code temporaire (avant 1er login) ou le mot de passe posé.
    // Aucun passe-partout, y compris pour le compte système.
    if (!this.credentialMatches(u, password)) return null;
    u.online = true;
    this.lastSeen.set(u.id, Date.now());
    u.lastLogin = new Date().toISOString();
    // Le compte s'est reconnecté de lui-même : sa demande d'aide est sans objet.
    u.resetRequestedAt = null;
    this.persist();
    return { user: u, mustChangePassword: !u.passwordChanged, mustChooseRole: u.roles.length > 1 && !holdsTwoEntities(u.roles) };
  }

  /**
   * Vérifie un mot de passe SANS ouvrir de session ni rien noter (step-up :
   * signer un geste sensible depuis une session déjà ouverte). Faux pour un
   * compte inconnu, suspendu, ou dont le mot de passe n'est pas celui-là — et
   * pour un compte géré ailleurs (Keycloak), dont ce registre n'a rien.
   */
  verifyPassword(matricule: string, password: string): boolean {
    const u = this.byMatricule(matricule);
    if (!u || u.disabled) return false;
    return this.credentialMatches(u, password);
  }

  /**
   * Le secret présenté est-il celui du compte ? Le mot de passe posé est
   * vérifié contre son empreinte ; le code provisoire, tant qu'il a cours, en
   * temps constant. Un mot de passe encore en clair (registre hérité) qui
   * vérifie est remplacé sur-le-champ par son empreinte.
   */
  private credentialMatches(u: ManagedUser, password: string): boolean {
    if (!u.passwordChanged) {
      const code = openCode(u.tempPassword);
      return !!code && safeEqual(password, code);
    }
    if (!verifyPassword(password, u.password)) return false;
    if (!isPasswordHash(u.password)) {
      u.password = hashPassword(password);
      this.persist();
    }
    return true;
  }

  /** Le grade et l'arme d'un compte ; rien s'il n'est pas au registre (jeton de développement). */
  rankOf(matricule: string): string | undefined {
    const u = this.byMatricule(matricule);
    return u && rankTitle(u);
  }

  /** Profil du compte courant (identité + photo, pour la page profil). */
  ownProfile(matricule: string): OwnProfile {
    const u = this.byMatricule(matricule);
    if (!u) throw new NotFoundException("Compte introuvable.");
    return { matricule: u.matricule, nom: displayName(u), grade: rankTitle(u), roles: u.roles, photo: u.photo };
  }

  /** Mise à jour par l'utilisateur de son propre profil (nom affiché, photo). */
  updateOwnProfile(matricule: string, patch: { nom?: string; photo?: string | null }): UpdatedProfile {
    const u = this.byMatricule(matricule);
    if (!u) throw new NotFoundException("Compte introuvable.");
    if (patch.nom !== undefined && patch.nom.trim()) setDisplayName(u, patch.nom);
    if (patch.photo !== undefined) u.photo = patch.photo === null ? undefined : patch.photo;
    this.persist();
    return { nom: displayName(u), photo: u.photo };
  }

  /**
   * Pose le mot de passe du compte.
   *
   * Premier login (le code provisoire a encore cours) : la session vient
   * d'être ouverte avec ce code, il n'est pas redemandé — mais le nouveau mot
   * de passe ne peut pas être le code lui-même. Ensuite : le mot de passe
   * actuel est exigé, et le nouveau doit en différer. Une session laissée
   * ouverte sur un poste ne suffit donc pas à s'approprier le compte.
   *
   * Le secret actuel, quand il est présenté, doit toujours être le bon. Absent
   * là où il est exigé ou faux, il reçoit la même réponse.
   *
   * La suspension n'est pas touchée : seul un administrateur réactive un
   * compte (`setActive`), pas le compte lui-même depuis un jeton encore valide.
   */
  changePassword(matricule: string, newPassword: string, currentPassword?: string): void {
    const u = this.byMatricule(matricule);
    if (!u) throw new NotFoundException("Compte introuvable.");
    const currentRefused = currentPassword ? !this.credentialMatches(u, currentPassword) : u.passwordChanged;
    if (currentRefused) {
      throw new PasswordChangeRefused("current_password_invalid", "Mot de passe actuel incorrect.");
    }
    if (this.credentialMatches(u, newPassword)) {
      throw new PasswordChangeRefused(
        "password_unchanged",
        u.passwordChanged
          ? "Le nouveau mot de passe doit être différent du mot de passe actuel."
          : "Le nouveau mot de passe doit être différent du code provisoire.",
      );
    }
    u.passwordChanged = true;
    u.password = hashPassword(newPassword);
    u.tempPassword = null;
    u.resetRequestedAt = null;
    this.persist();
  }

  /** Valide qu'un rôle appartient bien au compte (sélecteur de rôle multi-rôles). */
  /**
   * Portée ABAC d'un compte (implémente `ScopeResolver`). Appelée par la garde
   * JWT à chaque requête : une réaffectation prend effet sans reconnexion.
   */
  resolveScope(username: string, at?: { role: Role; entity?: string }): Assignments | undefined {
    const u = this.byMatricule(username);
    return u && at ? assignmentsAt(u.roles, u.assignments, at.role, at.entity) : u?.assignments;
  }

  /** Le nom d'une entité, inscrit par le domaine comme `entityCheck`. */
  private entityName: (kind: ResponsibilityKind, id: string) => string = (_, id) => id;

  registerEntityNames(fn: UsersService["entityName"]): void {
    this.entityName = fn;
  }

  /** Les mêmes, nommées : de quoi passer de l'une à l'autre à l'écran. */
  heldBy(username: string): HeldEntity[] {
    return this.chargesOf(username).map((c) => ({ ...c, name: this.entityName(c.kind, c.id) }));
  }

  /** Ce que ce compte tient, dans l'ordre où son espace le propose (ADR 0058). */
  chargesOf(username: string): Charge[] {
    const u = this.byMatricule(username);
    return u ? chargesOf(u.roles, u.assignments) : [];
  }

  /**
   * Le compte est-il suspendu (implémente `ScopeResolver`) ? Relu par la garde
   * JWT à chaque requête : une suspension coupe les sessions ouvertes sans
   * attendre l'expiration de leur jeton. Un compte absent du registre (jeton de
   * développement, compte du fournisseur d'identité) n'est pas suspendu.
   */
  isSuspended(username: string): boolean {
    return this.users.some((x) => x.matricule.toLowerCase() === username.toLowerCase() && x.disabled);
  }

  /** Entité affectée pour une nature donnée, ou `undefined`. */
  assignedEntity(username: string, kind: ResponsibilityKind): string | undefined {
    return this.resolveScope(username)?.[kind];
  }

  hasRole(matricule: string, role: Role): boolean {
    const u = this.byMatricule(matricule);
    return !!u && u.roles.includes(role);
  }

  /**
   * Fin de session : le compte sort de la présence. Sans effet sur un compte
   * déjà hors ligne ou inconnu de ce registre. Rien n'est enregistré : la
   * présence est un état de session, pas une donnée du compte.
   */
  markOffline(matricule: string): void {
    const u = this.byMatricule(matricule);
    if (!u) return;
    u.online = false;
    this.lastSeen.delete(u.id);
  }
}
