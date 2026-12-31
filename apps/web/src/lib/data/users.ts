// ============================================================================
// ARGOS — gestion des utilisateurs : initiales d'avatar et matrice
// rôle→fonctionnalités par défaut. Les comptes eux-mêmes viennent de l'API
// (`/iam/users`) ; l'application réelle du RBAC reste côté serveur.
// ============================================================================

import type { ModuleFeature } from "@/lib/api-client";
import type { Role } from "@/lib/roles";
import { ROLES } from "@/lib/roles";
import type { NavKey } from "@/lib/nav";

/** Un grade abrégé en tête d'un nom : « Cdt. », « Lt-Col. » (plusieurs lettres, puis un point). */
const GRADE_ABREGE = /^[A-Za-zÀ-ÿ-]{2,}\.$/;

/** Un grade ou un titre en toutes lettres, avec son arme : « Colonel-major d'infanterie », « Médecin-Cdt », « Commissaire divisionnaire ». */
const GRADE_ENTIER =
  /^(?:(?:(?:sous-)?lieutenant|(?:lt|lieutenant)-colonel|caporal|sergent|adjudant|capitaine|commandant|colonel)(?:-(?:chef|major))?|médecin-\S+|général(?: de (?:brigade|division|corps d'armée))?|commissaire(?: (?:divisionnaire|principale?))?|administrat(?:eur|rice)(?: générale?)?|ingénieure?(?: (?:principale?|en chef))?|attachée? de presse)(?: (?:d'|du |des |de la |de l')\S+)?\s+(?=\S)/i;

/**
 * Nom précédé du grade. Un nom qui porte déjà le sien (« Cdt. H. Alami ») reste
 * tel quel : l'annuaire affichait « Commandant Cdt. H. Alami ».
 */
export function nomAvecGrade(u: { nom: string; grade?: string | null }): string {
  const premier = u.nom.trim().split(/\s+/)[0] ?? "";
  return u.grade && !GRADE_ABREGE.test(premier) ? `${u.grade} ${u.nom}` : u.nom;
}

/** Le nom seul d'une signature : dans l'aperçu d'un canal, le grade et l'arme prendraient la place du message. */
export function nomSeul(signature: string): string {
  return signature.trim().replace(GRADE_ENTIER, "");
}

/**
 * Initiales pour l'avatar (2 lettres). Un grade en tête, abrégé (« Lt-Col. »)
 * ou entier (« Colonel-major »), n'est pas un prénom et ne compte pas :
 * « Lt-Col. S. Amrani » → « SA », « Colonel Tarik Mansouri » → « TM ».
 */
export function initials(nom: string): string {
  const mots = nom.trim().replace(GRADE_ENTIER, "").split(/\s+/).filter(Boolean);
  const sansGrade = mots.length > 1 && GRADE_ABREGE.test(mots[0]) ? mots.slice(1) : mots;
  const lettres = sansGrade
    .map((m) => m.replace(/^[^A-Za-zÀ-ÿ]+/, "")[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return lettres || nom.slice(0, 2).toUpperCase();
}

// --- Matrice rôle → fonctionnalités ----------------------------------------

/**
 * Nom que l'API donne à chaque module de la matrice. Le poste nomme un module
 * par la clé de son écran ; le serveur, par la fonctionnalité de sa matrice des
 * permissions. Deux noms diffèrent (`equip` ↔ `equipment`, `hospitals` ↔
 * `hospinet`). Cette table est la seule correspondance : le client d'API
 * (`lib/api.ts`) s'en sert dans les deux sens, les écrans ne voient que les
 * clés du poste.
 */
export const API_FEATURE_OF = {
  dashboard: "dashboard",
  incidents: "incidents",
  map: "map",
  dispatch: "dispatch",
  triage: "triage",
  equip: "equipment",
  units: "units",
  personnel: "personnel",
  workorders: "workorders",
  hospitals: "hospinet",
  ics: "ics",
  damage: "damage",
  shelters: "shelters",
  orsec: "orsec",
  plans: "plans",
  comms: "comms",
  reports: "reports",
  analytics: "analytics",
  assistant: "assistant",
} as const satisfies Partial<Record<NavKey, ModuleFeature>>;

/** Un module de la matrice, nommé par la clé de son écran. */
export type WebFeature = keyof typeof API_FEATURE_OF;

function isWebFeature(feature: string): feature is WebFeature {
  return Object.prototype.hasOwnProperty.call(API_FEATURE_OF, feature);
}

/**
 * Fonctionnalités (modules) dont l'accès est pilotable par rôle, dans l'ordre
 * des colonnes de l'écran « Rôles & fonctionnalités ». Le Super Administrateur
 * ouvre ou ferme ces cases par rôle ; superadmin et admin ont tout (verrouillé).
 */
export const MODULE_FEATURES: WebFeature[] = [
  "dashboard", "incidents", "map", "dispatch", "triage",
  "equip", "units", "personnel", "workorders",
  "hospitals", "ics", "damage", "shelters",
  "orsec", "plans", "comms", "reports", "analytics", "assistant",
];

/**
 * Nom d'API d'une fonctionnalité. Une clé du poste est traduite ; un nom que
 * le serveur emploie déjà passe tel quel.
 */
export function toApiFeature(feature: WebFeature | ModuleFeature): ModuleFeature {
  return isWebFeature(feature) ? API_FEATURE_OF[feature] : feature;
}

const ALL_ON = (): Record<string, boolean> => Object.fromEntries(MODULE_FEATURES.map((k) => [k, true]));

/** Construit un jeu de fonctionnalités à partir de la liste des modules autorisés. */
function featuresFrom(allowed: WebFeature[]): Record<string, boolean> {
  return Object.fromEntries(MODULE_FEATURES.map((k) => [k, allowed.includes(k)]));
}

/**
 * Fonctionnalités ouvertes par défaut à chaque rôle : le réglage par défaut du
 * serveur — un rôle voit un module s'il a le droit de le consulter — écrit
 * avec les clés du poste. C'est l'état du poste avant la première réponse de
 * l'API, et la référence de l'écran « Rôles & fonctionnalités » (écarts,
 * réinitialisation). Les deux paquets ne s'importent pas : la même table est
 * figée par un test de chaque côté (`role-features.test.ts` ici,
 * `role-features-read.spec.ts` dans l'API).
 */
export const DEFAULT_ROLE_FEATURES: Record<Role, Record<string, boolean>> = {
  superadmin: ALL_ON(),
  admin: ALL_ON(),
  coia: featuresFrom(["dashboard", "incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  strategic: featuresFrom(["dashboard", "incidents", "map", "dispatch", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  place_arme: featuresFrom(["incidents", "map", "dispatch", "equip", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  far_chef: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  far_planification: featuresFrom(["incidents", "map", "equip", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  far_operations: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  far_logistique: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pct_chef: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pct_securite: featuresFrom(["incidents", "map", "dispatch", "equip", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pct_operations: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pct_logistique: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  interieur: featuresFrom(["incidents", "map", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  wali: featuresFrom(["incidents", "map", "dispatch", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pco_secretariat: featuresFrom(["incidents", "map", "dispatch", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pco_operations: featuresFrom(["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pco_logistique: featuresFrom(["incidents", "map", "dispatch", "equip", "units", "workorders", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pco_technique: featuresFrom(["incidents", "map", "units", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  pco_communication: featuresFrom(["incidents", "map", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"]),
  resp_hospital: featuresFrom(["incidents", "map", "triage", "hospitals", "comms", "assistant"]),
  resp_field_hospital: featuresFrom(["incidents", "map", "triage", "hospitals", "comms", "assistant"]),
  resp_shelter: featuresFrom(["incidents", "map", "shelters", "comms", "assistant"]),
  resp_morgue: featuresFrom(["incidents", "map", "triage", "comms", "assistant"]),
  resp_mobile_morgue: featuresFrom(["incidents", "map", "triage", "comms", "assistant"]),
  resp_unit: featuresFrom(["incidents", "map", "equip", "units", "personnel", "workorders", "damage", "comms", "analytics", "assistant"]),
  resp_equipment: featuresFrom(["incidents", "equip", "workorders", "comms", "assistant"]),
};

/** Copie profonde des défauts (état initial modifiable dans le store). */
export function defaultRoleFeatures(): Record<Role, Record<string, boolean>> {
  return Object.fromEntries(
    ROLES.map((r) => [r, { ...DEFAULT_ROLE_FEATURES[r] }]),
  ) as Record<Role, Record<string, boolean>>;
}

/**
 * La ligne d'un rôle telle que le serveur la tient, écrite avec les clés du
 * poste. Une case que le serveur ne donne pas prend sa valeur par défaut ; les
 * fonctionnalités du serveur sans module ici ne sont pas reprises.
 */
export function toWebFeatureSet(role: Role, row: Readonly<Record<string, boolean>> | undefined): Record<string, boolean> {
  return Object.fromEntries(
    MODULE_FEATURES.map((k) => [k, row?.[API_FEATURE_OF[k]] ?? DEFAULT_ROLE_FEATURES[role][k]]),
  );
}

/** La matrice du serveur, rôle par rôle, écrite avec les clés du poste. */
export function toWebRoleFeatures(
  matrix: Readonly<Partial<Record<Role, Readonly<Record<string, boolean>>>>>,
): Record<Role, Record<string, boolean>> {
  return Object.fromEntries(
    ROLES.map((r) => [r, toWebFeatureSet(r, matrix[r])]),
  ) as Record<Role, Record<string, boolean>>;
}
