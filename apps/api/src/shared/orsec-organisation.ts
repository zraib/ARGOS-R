// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Trois échelons sous la Direction stratégique (le Wali ou le Gouverneur) :
//
//   PC opérationnel (PCO)  tient la région : il coordonne avec le PC tactique ;
//   PC tactique (PCT)      conduit UNE opération, sur le terrain ;
//   PC FAR                 commande les moyens militaires de cette opération,
//                          subordonné au PC tactique.
//
// Une CELLULE (ou équipe) est un rôle de la plateforme : c'est elle qui porte
// les droits. Une SOUS-CELLULE est la fonction qu'un titulaire y occupe : elle
// donne son titre et range son poste de travail, mais ne change pas ses droits,
// pour que deux titulaires d'une même cellule se relèvent sans rien perdre.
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

/** Une fonction occupée dans une cellule. */
export interface SousCellule {
  id: string;
  label: string;
}

/** Une cellule du dispositif : le rôle qui la porte, son échelon, ses sous-cellules. */
export interface Cellule {
  role: Role;
  echelon: Echelon;
  /** Nom court, sans l'échelon (« Cellule opérations »). */
  label: string;
  fonctions: readonly SousCellule[];
}

export const CELLULES: readonly Cellule[] = [
  { role: "pco_secretariat", echelon: "pco", label: "Secrétariat et synthèse", fonctions: [
    { id: "pco_secretariat_general", label: "Secrétariat Général" },
  ] },
  { role: "pco_operations", echelon: "pco", label: "Cellule opérations", fonctions: [
    { id: "pco_coordination", label: "Coordination" },
    { id: "pco_secours", label: "Secours et Interventions" },
    { id: "pco_actions_medicales", label: "Actions médicales" },
    { id: "pco_ordre_public", label: "Ordre Public et Appui Opérationnel" },
  ] },
  { role: "pco_logistique", echelon: "pco", label: "Cellule logistique", fonctions: [
    { id: "pco_ravitaillement", label: "Ravitaillement et Infrastructures" },
    { id: "pco_soutien_logistique", label: "Soutien logistique" },
    { id: "pco_soutien_medical", label: "Soutien médical" },
  ] },
  { role: "pco_technique", echelon: "pco", label: "Cellule technique", fonctions: [
    { id: "pco_risques_naturels", label: "Risques naturels" },
    { id: "pco_risques_technologiques", label: "Risques technologiques" },
    { id: "pco_feux_forets", label: "Risques de feux de forêts" },
  ] },
  { role: "pco_communication", echelon: "pco", label: "Cellule communication et information", fonctions: [
    { id: "pco_medias", label: "Communication et Relations Médias" },
  ] },
  { role: "pct_chef", echelon: "pct", label: "Chef PC", fonctions: [] },
  { role: "pct_securite", echelon: "pct", label: "Équipe sécurité", fonctions: [
    { id: "pct_securisation", label: "Sécurisation" },
  ] },
  { role: "pct_operations", echelon: "pct", label: "Équipe opérations", fonctions: [
    { id: "pct_secours", label: "Secours et sauvetage" },
    { id: "pct_medical", label: "Médical" },
    { id: "pct_actions_sociales", label: "Actions sociales" },
  ] },
  { role: "pct_logistique", echelon: "pct", label: "Équipe logistique", fonctions: [
    { id: "pct_maintien_condition", label: "Maintien en condition" },
    { id: "pct_intendance", label: "Soutien intendance" },
    { id: "pct_soutien_medical", label: "Soutien médical" },
  ] },
  { role: "far_chef", echelon: "far", label: "Chef PC", fonctions: [] },
  { role: "far_planification", echelon: "far", label: "Cellule planification et renseignement", fonctions: [
    { id: "far_plans", label: "Planification" },
    { id: "far_renseignement", label: "Sécurité et renseignement" },
  ] },
  { role: "far_operations", echelon: "far", label: "Cellule opérations et synthèse", fonctions: [
    { id: "far_secours", label: "Secours et sauvetage" },
    { id: "far_3d", label: "3D" },
    { id: "far_2d", label: "2D" },
    { id: "far_medical", label: "Médical" },
    { id: "far_synthese", label: "Synthèse" },
  ] },
  { role: "far_logistique", echelon: "far", label: "Cellule logistique", fonctions: [
    { id: "far_maintien_condition", label: "Maintien en condition" },
    { id: "far_subsistance", label: "Subsistance, Hébergement et Ravitaillement" },
    { id: "far_soutien_medical", label: "Soutien médical" },
  ] },
];

/** Tous les identifiants de sous-cellule (validation des saisies). */
export const FONCTIONS: readonly string[] = CELLULES.flatMap((c) => c.fonctions.map((f) => f.id));

/** La cellule que porte ce rôle, `undefined` pour un rôle hors dispositif. */
export function celluleOf(role: Role): Cellule | undefined {
  return CELLULES.find((c) => c.role === role);
}

/** L'échelon de ce rôle — la Direction stratégique pour le Wali. */
export function echelonOf(role: Role): Echelon | undefined {
  return role === "wali" ? "strategique" : celluleOf(role)?.echelon;
}

/** La cellule où cette fonction s'exerce. */
export function celluleOfFonction(fonction: string): Cellule | undefined {
  return CELLULES.find((c) => c.fonctions.some((f) => f.id === fonction));
}

/** Le libellé d'une fonction, vide si elle est inconnue. */
export function fonctionLabel(fonction: string | undefined): string {
  if (!fonction) return "";
  return celluleOfFonction(fonction)?.fonctions.find((f) => f.id === fonction)?.label ?? "";
}
