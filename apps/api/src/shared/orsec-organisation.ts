// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// IRIS est une plateforme militaire. Le COIA active un PC FAR pour un incident
// ou une mission ; le PC tactique lui est subordonné ; le PC opérationnel, civil,
// coordonne avec eux :
//
//   PC FAR                 conduit l'opération et affecte les unités ;
//   PC tactique (PCT)      les met en œuvre sur le terrain ;
//   PC opérationnel (PCO)  tient la région pour le Ministère de l'Intérieur,
//                          sous la direction du Wali.
//
// Les cellules coordonnent « chacune au niveau parallèle correspondant »
// (`VIS_A_VIS`) : opérations avec opérations, logistique avec logistique.
//
// Une CELLULE (ou équipe) est un rôle de la plateforme : c'est elle qui porte
// les droits, et c'est à elle qu'un compte est rattaché. Une SOUS-CELLULE est
// une ATTRIBUTION de la cellule, ce dont elle a la charge : elle se lit sur la
// cellule, elle ne se saisit pas sur un compte.
// ============================================================================

import type { Role } from "@/shared/permissions";

export const ECHELONS = ["strategique", "pco", "pct", "far"] as const;
export type Echelon = (typeof ECHELONS)[number];

export const ECHELON_LABELS: Record<Echelon, string> = {
  strategique: "Direction stratégique",
  pco: "PC opérationnel",
  pct: "PC tactique",
  far: "PC FAR",
};

/** Une attribution d'une cellule : une sous-cellule de l'organigramme. */
export interface Attribution {
  id: string;
  label: string;
}

/** Une cellule du dispositif : le rôle qui la porte, son échelon, ses sous-cellules. */
export interface Cellule {
  role: Role;
  echelon: Echelon;
  /** Nom court, sans l'échelon (« Cellule opérations »). */
  label: string;
  attributions: readonly Attribution[];
}

export const CELLULES: readonly Cellule[] = [
  { role: "pco_secretariat", echelon: "pco", label: "Secrétariat et synthèse", attributions: [
    { id: "pco_secretariat_general", label: "Secrétariat Général" },
  ] },
  { role: "pco_operations", echelon: "pco", label: "Cellule opérations", attributions: [
    { id: "pco_coordination", label: "Coordination" },
    { id: "pco_secours", label: "Secours et Interventions" },
    { id: "pco_actions_medicales", label: "Actions médicales" },
    { id: "pco_ordre_public", label: "Ordre Public et Appui Opérationnel" },
  ] },
  { role: "pco_logistique", echelon: "pco", label: "Cellule logistique", attributions: [
    { id: "pco_ravitaillement", label: "Ravitaillement et Infrastructures" },
    { id: "pco_soutien_logistique", label: "Soutien logistique" },
    { id: "pco_soutien_medical", label: "Soutien médical" },
  ] },
  { role: "pco_technique", echelon: "pco", label: "Cellule technique", attributions: [
    { id: "pco_risques_naturels", label: "Risques naturels" },
    { id: "pco_risques_technologiques", label: "Risques technologiques" },
    { id: "pco_feux_forets", label: "Risques de feux de forêts" },
  ] },
  { role: "pco_communication", echelon: "pco", label: "Cellule communication et information", attributions: [
    { id: "pco_medias", label: "Communication et Relations Médias" },
  ] },
  { role: "pct_chef", echelon: "pct", label: "Chef PC", attributions: [] },
  { role: "pct_securite", echelon: "pct", label: "Équipe sécurité", attributions: [
    { id: "pct_securisation", label: "Sécurisation" },
  ] },
  { role: "pct_operations", echelon: "pct", label: "Équipe opérations", attributions: [
    { id: "pct_secours", label: "Secours et sauvetage" },
    { id: "pct_medical", label: "Médical" },
    { id: "pct_actions_sociales", label: "Actions sociales" },
  ] },
  { role: "pct_logistique", echelon: "pct", label: "Équipe logistique", attributions: [
    { id: "pct_maintien_condition", label: "Maintien en condition" },
    { id: "pct_intendance", label: "Soutien intendance" },
    { id: "pct_soutien_medical", label: "Soutien médical" },
  ] },
  { role: "far_chef", echelon: "far", label: "Chef PC", attributions: [] },
  { role: "far_planification", echelon: "far", label: "Cellule planification et renseignement", attributions: [
    { id: "far_plans", label: "Planification" },
    { id: "far_renseignement", label: "Sécurité et renseignement" },
  ] },
  { role: "far_operations", echelon: "far", label: "Cellule opérations et synthèse", attributions: [
    { id: "far_secours", label: "Secours et sauvetage" },
    { id: "far_3d", label: "3D" },
    { id: "far_2d", label: "2D" },
    { id: "far_medical", label: "Médical" },
    { id: "far_synthese", label: "Synthèse" },
  ] },
  { role: "far_logistique", echelon: "far", label: "Cellule logistique", attributions: [
    { id: "far_maintien_condition", label: "Maintien en condition" },
    { id: "far_subsistance", label: "Subsistance, Hébergement et Ravitaillement" },
    { id: "far_soutien_medical", label: "Soutien médical" },
  ] },
];

/**
 * Les cellules qui se font face d'un PC à l'autre. La Cellule communication n'a
 * pas de vis-à-vis dans l'organigramme : elle s'adresse aux chefs.
 */
export const VIS_A_VIS: readonly (readonly Role[])[] = [
  ["pco_secretariat", "pct_chef", "far_chef"],
  ["pco_operations", "pct_operations", "far_operations"],
  ["pco_logistique", "pct_logistique", "far_logistique"],
  ["pco_technique", "pct_securite", "far_planification"],
];

/** Les cellules d'en face, dans les autres PC. */
export function visAVisDe(role: Role): Role[] {
  return VIS_A_VIS.find((l) => l.includes(role))?.filter((r) => r !== role) ?? [];
}

/** La cellule que porte ce rôle, `undefined` pour un rôle hors dispositif. */
export function celluleOf(role: Role): Cellule | undefined {
  return CELLULES.find((c) => c.role === role);
}

/** L'échelon de ce rôle — la Direction stratégique pour le Wali. */
export function echelonOf(role: Role): Echelon | undefined {
  return role === "wali" ? "strategique" : celluleOf(role)?.echelon;
}
