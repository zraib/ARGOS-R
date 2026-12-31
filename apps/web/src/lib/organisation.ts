// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Miroir de `shared/orsec-organisation.ts` côté API : treize cellules et
// équipes réparties sur trois postes de commandement, et leurs attributions
// (les sous-cellules). Un compte tient une cellule ; les attributions disent ce
// dont elle a la charge. Les deux paquets ne s'importent pas : un test fige la
// même liste de chaque côté.
// ============================================================================

import type { ModulesDict } from "@/lib/i18n/modules";
import type { Role } from "@/lib/roles";

export const ECHELONS = ["pco", "pct", "far"] as const;
export type Echelon = (typeof ECHELONS)[number];

export const CELLULES = [
  { role: "pco_secretariat", echelon: "pco", attributions: ["pco_secretariat_general"] },
  { role: "pco_operations", echelon: "pco", attributions: ["pco_coordination", "pco_secours", "pco_actions_medicales", "pco_ordre_public"] },
  { role: "pco_logistique", echelon: "pco", attributions: ["pco_ravitaillement", "pco_soutien_logistique", "pco_soutien_medical"] },
  { role: "pco_technique", echelon: "pco", attributions: ["pco_risques_naturels", "pco_risques_technologiques", "pco_feux_forets"] },
  { role: "pco_communication", echelon: "pco", attributions: ["pco_medias"] },
  { role: "pct_chef", echelon: "pct", attributions: [] },
  { role: "pct_securite", echelon: "pct", attributions: ["pct_securisation"] },
  { role: "pct_operations", echelon: "pct", attributions: ["pct_secours", "pct_medical", "pct_actions_sociales"] },
  { role: "pct_logistique", echelon: "pct", attributions: ["pct_maintien_condition", "pct_intendance", "pct_soutien_medical"] },
  { role: "far_chef", echelon: "far", attributions: [] },
  { role: "far_planification", echelon: "far", attributions: ["far_plans", "far_renseignement"] },
  { role: "far_operations", echelon: "far", attributions: ["far_secours", "far_3d", "far_2d", "far_medical", "far_synthese"] },
  { role: "far_logistique", echelon: "far", attributions: ["far_maintien_condition", "far_subsistance", "far_soutien_medical"] },
] as const satisfies readonly { role: Role; echelon: Echelon; attributions: readonly string[] }[];

/** Un rôle qui porte une cellule du dispositif. */
export type CelluleRole = (typeof CELLULES)[number]["role"];
/** Identifiant d'une sous-cellule. */
export type Attribution = (typeof CELLULES)[number]["attributions"][number];

export interface Cellule {
  role: CelluleRole;
  echelon: Echelon;
  attributions: readonly Attribution[];
}

/** La cellule que porte ce rôle, `undefined` hors du dispositif. */
export function celluleOf(role: Role): Cellule | undefined {
  return CELLULES.find((c) => c.role === role);
}

/** Ce dont la cellule a la charge, en toutes lettres et dans l'ordre de l'organigramme ; vide hors du dispositif. */
export function attributionsOf(m: ModulesDict, role: Role): string {
  const c = celluleOf(role);
  return c ? c.attributions.map((x) => m.organisation.attributions[x]).join(", ") : "";
}
