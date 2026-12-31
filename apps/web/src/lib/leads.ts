// ============================================================================
// IRIS — le responsable désigné d'une capacité (ADR 0035)
//
// Commandant d'une unité, directeur d'un hôpital ou d'un hôpital de campagne,
// responsable d'un abri ou d'un site mortuaire : un compte de la plateforme,
// désigné sur la fiche. La désignation ne donne aucun droit ; les droits
// restent ceux du profil et de l'affectation du compte.
//
// Ici, ce qui se calcule sans écran : chercher un compte, ranger les
// candidats, dire ce qu'un compte tient déjà. Module pur, testable seul.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

export type LeadCandidate = components["schemas"]["LeadCandidate"];
export type EntityLead = components["schemas"]["EntityLead"];

export const LEAD_KINDS = ["unit", "hospital", "field_hospital", "shelter", "morgue"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

/** Ce que l'écran retient d'un choix, avant que le serveur ne le date. */
export interface LeadChoice {
  matricule: string;
  nom: string;
  grade?: string;
}

/** Les profils qui tiennent d'ordinaire chaque nature de capacité : ils passent en tête des propositions. */
export const LEAD_ROLES: Record<LeadKind, readonly string[]> = {
  unit: ["resp_unit"],
  hospital: ["resp_hospital"],
  field_hospital: ["resp_field_hospital"],
  shelter: ["resp_shelter"],
  morgue: ["resp_morgue", "resp_mobile_morgue"],
};

/** Sans accents, en minuscules : « Équipe » se trouve en tapant « equipe ». */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Le nom tel qu'on l'écrit : le grade devant, sauf s'il y est déjà (« Col.
 * Bennani ») — la même règle que le serveur pour le texte du commandant.
 */
export function leadText(lead: { nom: string; grade?: string } | null | undefined): string {
  if (!lead) return "";
  const nom = lead.nom.trim();
  const grade = lead.grade?.trim();
  if (!grade) return nom;
  if (fold(nom).startsWith(fold(grade)) || /^[A-Za-zÀ-ÿ-]{2,8}\.\s/.test(nom)) return nom;
  return `${grade} ${nom}`;
}

/** Deux lettres pour l'avatar : celles du nom, pas du grade. */
export function leadInitials(nom: string): string {
  const parts = nom.replace(/^[A-Za-zÀ-ÿ-]{2,8}\.\s+/, "").trim().split(/\s+/).filter(Boolean);
  const two = parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "").slice(0, 2);
  return two.toUpperCase();
}

/**
 * Les candidats qui répondent à la recherche, les mieux placés d'abord :
 * chaque mot tapé doit se trouver dans le grade, le nom ou le matricule ; le
 * profil qui tient d'ordinaire cette capacité passe devant ; puis le nom qui
 * COMMENCE par ce qu'on a tapé ; puis l'ordre alphabétique.
 */
export function rankCandidates(list: readonly LeadCandidate[], query: string, kind: LeadKind, limit = 8): LeadCandidate[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const usual = LEAD_ROLES[kind];
  const first = words[0] ?? "";
  const scored: { c: LeadCandidate; fit: number; starts: number }[] = [];
  for (const c of list) {
    const hay = fold(`${c.grade ?? ""} ${c.nom} ${c.matricule}`);
    if (!words.every((w) => hay.includes(w))) continue;
    const fit = c.roles.some((r) => usual.includes(r)) ? 0 : 1;
    const starts = first && (fold(c.nom).startsWith(first) || fold(c.matricule).startsWith(first)) ? 0 : 1;
    scored.push({ c, fit, starts });
  }
  scored.sort((a, b) => a.fit - b.fit || a.starts - b.starts || a.c.nom.localeCompare(b.c.nom, "fr"));
  return scored.slice(0, limit).map((x) => x.c);
}

/** Une capacité tenue par quelqu'un, pour dire « tient déjà ». */
export interface LedEntity {
  kind: LeadKind;
  id: string;
  nom: string;
}

type WithLead = { id: string; nom: string; lead?: EntityLead | null };

/**
 * Ce qu'un compte tient déjà, toutes natures confondues — pour qu'on sache,
 * en le désignant, qu'il commande ailleurs. `except` écarte la fiche qu'on
 * est en train de modifier.
 */
export function ledBy(
  matricule: string,
  sources: Partial<Record<LeadKind, readonly WithLead[]>>,
  except?: { kind: LeadKind; id: string },
): LedEntity[] {
  const m = matricule.toLowerCase();
  const out: LedEntity[] = [];
  for (const kind of LEAD_KINDS) {
    for (const e of sources[kind] ?? []) {
      if (e.lead?.matricule.toLowerCase() !== m) continue;
      if (except && except.kind === kind && except.id === e.id) continue;
      out.push({ kind, id: e.id, nom: e.nom });
    }
  }
  return out;
}

/** La valeur à envoyer au serveur : le matricule, `""` pour retirer, rien si inchangé. */
export function leadPatch(before: { matricule: string } | null | undefined, after: { matricule: string } | null): string | undefined {
  const a = before?.matricule ?? "";
  const b = after?.matricule ?? "";
  if (a.toLowerCase() === b.toLowerCase()) return undefined;
  return b;
}
