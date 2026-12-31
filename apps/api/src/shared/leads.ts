// ============================================================================
// IRIS — le responsable de chaque capacité (ADR 0035)
//
// Une unité a un commandant, un hôpital et un hôpital de campagne un
// directeur, un abri, un site mortuaire et une morgue mobile un responsable.
// Ce responsable est un COMPTE de la plateforme : on le choisit parmi les
// comptes existants, et la fiche garde son matricule, son nom et son grade
// tels qu'ils étaient au moment où il a été désigné.
//
// La désignation ne donne AUCUN droit : ce qu'un compte peut faire reste
// réglé par ses rôles et ses rattachements (ABAC, `responsibilities.ts`).
// Désigner le directeur d'un hôpital ne fait pas de lui son administrateur
// sur la plateforme ; c'est l'écran des comptes qui le décide. Les deux se
// rejoignent à l'affichage : la fiche montre d'abord le responsable désigné,
// et, à défaut, le compte rattaché à l'entité.
// ============================================================================

import type { Role } from "@/shared/permissions";

/** Les capacités qui ont un responsable désigné. */
export const LEAD_KINDS = ["unit", "hospital", "field_hospital", "shelter", "morgue"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

/** Le responsable désigné d'une capacité. */
export interface EntityLead {
  /** Matricule du compte. */
  matricule: string;
  /** Nom affiché du compte au moment de la désignation (« Prénom Nom »). */
  nom: string;
  grade?: string;
  /** Heure de la désignation (ISO 8601, horloge du serveur). */
  at: string;
}

/** Un compte qu'on peut désigner : ce que la fenêtre de création en montre. */
export interface LeadCandidate {
  matricule: string;
  nom: string;
  grade?: string;
  roles: Role[];
  /** Sous-cellule ORSEC occupée (ADR 0040) : le titre à afficher, pas un droit. */
  fonction?: string;
}

/**
 * Le rôle qui, d'ordinaire, tient la charge : il classe les comptes proposés
 * (ceux qui le tiennent d'abord) et nomme la charge sur la fiche quand le
 * compte le tient. Une morgue est tenue par le responsable de son type : fixe
 * ou mobile.
 */
export const LEAD_ROLES: Record<LeadKind, readonly Role[]> = {
  unit: ["resp_unit"],
  hospital: ["resp_hospital"],
  field_hospital: ["resp_field_hospital", "resp_hospital"],
  shelter: ["resp_shelter"],
  morgue: ["resp_morgue", "resp_mobile_morgue"],
};

/** Le nom tel qu'il se lit sur une fiche : « Commandant S. Bennani ». */
export function leadLabel(lead: Pick<EntityLead, "nom" | "grade">): string {
  const nom = lead.nom.trim();
  const grade = lead.grade?.trim();
  if (!grade) return nom;
  // « Cdt. S. Bennani », grade « Commandant » : le grade est déjà dans le nom,
  // abrégé (deux lettres au moins avant le point — une initiale n'en a qu'une).
  if (nom.toLocaleLowerCase("fr").startsWith(grade.toLocaleLowerCase("fr")) || GRADE_PREFIX.test(nom)) return nom;
  return `${grade} ${nom}`;
}

const GRADE_PREFIX = /^[A-Za-zÀ-ÿ-]{2,8}\.\s/;

/** Le rôle qui nomme la charge pour CE compte : celui de la charge s'il le tient, sinon son premier rôle. */
export function leadRoleOf(kind: LeadKind, roles: readonly Role[]): Role | undefined {
  return LEAD_ROLES[kind].find((r) => roles.includes(r)) ?? roles[0];
}
