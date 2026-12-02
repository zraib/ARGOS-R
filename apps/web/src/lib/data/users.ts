// ============================================================================
// ARGOS — gestion des utilisateurs : initiales d'avatar et matrice
// rôle→fonctionnalités par défaut. Les comptes eux-mêmes viennent de l'API
// (`/iam/users`) ; l'application réelle du RBAC reste côté serveur.
// ============================================================================

import type { Role } from "@/lib/roles";
import { ROLES } from "@/lib/roles";
import type { NavKey } from "@/lib/nav";

/**
 * Initiales pour l'avatar (2 lettres). Un grade abrégé en tête (« Cdt. »,
 * « Lt-Col. » : plusieurs lettres suivies d'un point) n'est pas un prénom et
 * ne compte pas : « Lt-Col. S. Amrani » → « SA », « Mohammed Zraib » → « MZ ».
 */
export function initials(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  const sansGrade = mots.length > 1 && /^[A-Za-zÀ-ÿ-]{2,}\.$/.test(mots[0]) ? mots.slice(1) : mots;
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
 * Fonctionnalités (modules) dont l'accès est pilotable par rôle. Le Super
 * Administrateur peut activer/désactiver ces cases par rôle ; chaque rôle a un
 * jeu autorisé par défaut (ci-dessous). superadmin/admin ont tout (verrouillé).
 */
export const MODULE_FEATURES: NavKey[] = [
  "dashboard", "incidents", "map", "dispatch", "triage",
  "equip", "units", "personnel", "workorders",
  "hospitals", "ics", "damage", "shelters",
  "orsec", "plans", "comms", "reports", "analytics", "assistant",
];

const ALL_ON = (): Record<string, boolean> => Object.fromEntries(MODULE_FEATURES.map((k) => [k, true]));

/** Construit un jeu de fonctionnalités à partir de la liste des modules autorisés. */
function featuresFrom(allowed: NavKey[]): Record<string, boolean> {
  return Object.fromEntries(MODULE_FEATURES.map((k) => [k, allowed.includes(k)]));
}

/** Fonctionnalités autorisées par défaut pour chaque rôle. */
export const DEFAULT_ROLE_FEATURES: Record<Role, Record<string, boolean>> = {
  superadmin: ALL_ON(),
  admin: ALL_ON(),
  strategic: featuresFrom(["dashboard", "incidents", "map", "orsec", "plans", "reports", "analytics"]),
  // Rôles issus de la matrice : lecture large de la situation nationale.
  place_arme: featuresFrom(["dashboard", "incidents", "map", "comms", "reports", "analytics"]),
  wali: featuresFrom(["dashboard", "incidents", "map", "comms", "reports", "analytics"]),
  opcom: featuresFrom(["dashboard", "incidents", "map", "dispatch", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics"]),
  tacom: featuresFrom(["dashboard", "incidents", "map", "dispatch", "hospitals", "orsec", "plans", "comms", "reports"]),
  bluecell: featuresFrom(["dashboard", "incidents", "map", "dispatch", "triage", "ics", "comms"]),
  greencell: featuresFrom(["dashboard", "incidents", "map", "equip", "units", "personnel", "workorders", "comms"]),
  orangecell: featuresFrom(["dashboard", "incidents", "map", "comms", "reports"]),
  resp_hospital: featuresFrom(["dashboard", "incidents", "map", "hospitals", "comms"]),
  resp_shelter: featuresFrom(["dashboard", "incidents", "map", "shelters", "comms"]),
  resp_morgue: featuresFrom(["dashboard", "incidents", "map", "triage", "comms"]),
  resp_unit: featuresFrom(["dashboard", "incidents", "map", "units", "personnel", "comms"]),
  resp_equipment: featuresFrom(["dashboard", "incidents", "map", "equip", "workorders", "comms"]),
};

/** Copie profonde des défauts (état initial modifiable dans le store). */
export function defaultRoleFeatures(): Record<Role, Record<string, boolean>> {
  return Object.fromEntries(
    ROLES.map((r) => [r, { ...DEFAULT_ROLE_FEATURES[r] }]),
  ) as Record<Role, Record<string, boolean>>;
}
