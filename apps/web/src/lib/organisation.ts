// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Miroir de `shared/orsec-organisation.ts` côté API : treize cellules et
// équipes réparties sur trois postes de commandement, et la fonction (la
// sous-cellule) qu'un titulaire y occupe. Le RÔLE porte les droits ; la
// fonction donne le titre. Les deux paquets ne s'importent pas : le contrat
// (`FONCTIONS`) et un test figent la même liste de chaque côté.
// ============================================================================

import type { ModulesDict } from "@/lib/i18n/modules";
import type { Role } from "@/lib/roles";

export const ECHELONS = ["pco", "pct", "far"] as const;
export type Echelon = (typeof ECHELONS)[number];

export const CELLULES = [
  { role: "pco_secretariat", echelon: "pco", fonctions: ["pco_secretariat_general"] },
  { role: "pco_operations", echelon: "pco", fonctions: ["pco_coordination", "pco_secours", "pco_actions_medicales", "pco_ordre_public"] },
  { role: "pco_logistique", echelon: "pco", fonctions: ["pco_ravitaillement", "pco_soutien_logistique", "pco_soutien_medical"] },
  { role: "pco_technique", echelon: "pco", fonctions: ["pco_risques_naturels", "pco_risques_technologiques", "pco_feux_forets"] },
  { role: "pco_communication", echelon: "pco", fonctions: ["pco_medias"] },
  { role: "pct_chef", echelon: "pct", fonctions: [] },
  { role: "pct_securite", echelon: "pct", fonctions: ["pct_securisation"] },
  { role: "pct_operations", echelon: "pct", fonctions: ["pct_secours", "pct_medical", "pct_actions_sociales"] },
  { role: "pct_logistique", echelon: "pct", fonctions: ["pct_maintien_condition", "pct_intendance", "pct_soutien_medical"] },
  { role: "far_chef", echelon: "far", fonctions: [] },
  { role: "far_planification", echelon: "far", fonctions: ["far_plans", "far_renseignement"] },
  { role: "far_operations", echelon: "far", fonctions: ["far_secours", "far_3d", "far_2d", "far_medical", "far_synthese"] },
  { role: "far_logistique", echelon: "far", fonctions: ["far_maintien_condition", "far_subsistance", "far_soutien_medical"] },
] as const satisfies readonly { role: Role; echelon: Echelon; fonctions: readonly string[] }[];

/** Un rôle qui porte une cellule du dispositif. */
export type CelluleRole = (typeof CELLULES)[number]["role"];
/** Identifiant d'une sous-cellule. */
export type Fonction = (typeof CELLULES)[number]["fonctions"][number];

export interface Cellule {
  role: CelluleRole;
  echelon: Echelon;
  fonctions: readonly Fonction[];
}

/** La cellule que porte ce rôle, `undefined` hors du dispositif. */
export function celluleOf(role: Role): Cellule | undefined {
  return CELLULES.find((c) => c.role === role);
}

/** Les fonctions ouvertes à un compte qui tient ces rôles, dans l'ordre de l'organigramme. */
export function fonctionsOf(roles: readonly Role[]): Fonction[] {
  return CELLULES.filter((c) => roles.includes(c.role)).flatMap((c) => [...c.fonctions]);
}

/** L'identifiant est-il celui d'une fonction du dispositif ? */
export function isFonction(v: string | null | undefined): v is Fonction {
  return !!v && CELLULES.some((c) => (c.fonctions as readonly string[]).includes(v));
}

/**
 * Le titre à montrer pour un rôle : la fonction occupée et son poste de
 * commandement (« Soutien médical · PCO ») quand le compte en tient une dans
 * cette cellule, le nom du rôle sinon.
 */
export function titreOf(m: ModulesDict, role: string, fonction?: string | null): string {
  const c = celluleOf(role as Role);
  if (c && isFonction(fonction) && c.fonctions.includes(fonction)) return `${m.organisation.fonctions[fonction]} · ${m.organisation.sigles[c.echelon]}`;
  return m.roles[role as Role] ?? role;
}

/** Les titres d'un compte à plusieurs rôles, dans l'ordre de ses rôles. */
export function titresOf(m: ModulesDict, roles: readonly string[], fonction?: string | null): string[] {
  return roles.map((r) => titreOf(m, r, fonction));
}
