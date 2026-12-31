// ============================================================================
// IRIS — militaire ou civil : de quel côté est un moyen, et ce que cela change
//
// IRIS est une plateforme militaire où des civils collaborent. Chaque moyen
// (unité, hôpital, hôpital de campagne, morgue, abri) est donc d'un côté ou de
// l'autre, et trois règles du commandement (31 décembre 2026) en dépendent :
//
//   QUI L'AFFECTE — « l'affectation d'une unité se fait à partir du COIA ou PC
//     FAR » vaut pour les moyens militaires ; la Protection civile, la Sûreté
//     nationale et les Forces auxiliaires relèvent du PC opérationnel, que le
//     Wali dirige. Le PC tactique met en œuvre les unités des deux côtés.
//   QUI LE VOIT — un compte civil ne voit RIEN des moyens militaires, sauf ce
//     que le PC FAR lui partage sur un incident (`MeansShare`).
//   À QUI ON S'ADRESSE — la Gendarmerie Royale garde sa propre hiérarchie : on
//     ne lui donne pas un ordre, on lui adresse une demande.
//
// Un moyen dont le côté n'est pas connu est tenu pour MILITAIRE : se tromper
// dans ce sens cache un moyen, se tromper dans l'autre en révèle un.
// ============================================================================

import type { Role } from "@/shared/permissions";
import { isCollaborateurCivil } from "@/shared/responsibilities";
import type { UnitCorps } from "@/shared/unit-corps";

export const SIDES = ["military", "civil"] as const;
export type Side = (typeof SIDES)[number];

/** Les natures de moyens qui ont un côté, et qu'on peut partager. */
export const MEANS_KINDS = ["unit", "hospital", "field_hospital", "morgue", "shelter"] as const;
export type MeansKind = (typeof MEANS_KINDS)[number];

/** Un moyen militaire que le PC FAR laisse voir aux civils d'un incident. */
export interface MeansShare {
  kind: MeansKind;
  id: string;
  /** Matricule de celui qui a partagé, et l'heure du serveur (ISO 8601). */
  by: string;
  at: string;
}

/** Les corps que commande le PC opérationnel. */
const CIVIL_CORPS: readonly UnitCorps[] = ["pc", "dgsn", "fa"];

export function sideOfCorps(corps: UnitCorps | undefined): Side {
  return corps && CIVIL_CORPS.includes(corps) ? "civil" : "military";
}

/** Le réseau d'un établissement : « mil » et « mil_field » sont ceux des FAR ; sans nature déclarée, il est du réseau public. */
export function sideOfHospitalKind(kind: string | undefined): Side {
  return kind?.startsWith("mil") ? "military" : "civil";
}

/** Un ordre se donne ; à la Gendarmerie Royale, on adresse une demande, que sa hiérarchie accepte ou non. */
export function isRequested(corps: UnitCorps | undefined): boolean {
  return corps === "gr";
}

/**
 * Le côté qu'un rôle affecte. Les deux pour l'administration ; pour les autres,
 * le leur. Le DROIT d'affecter reste celui de la matrice (`unit_assignments`,
 * `assignments`). La même règle dit de quel côté un rôle TIENT les fiches.
 */
export function assignableSides(role: Role): readonly Side[] {
  if (role === "superadmin" || role === "admin") return SIDES;
  return isCollaborateurCivil(role) ? ["civil"] : ["military"];
}

/** Pourquoi ce rôle ne modifie pas la fiche d'un moyen de ce côté. */
export function maintainRefusal(side: Side): string {
  return side === "military"
    ? "Cette fiche est celle d'un moyen militaire : son responsable, le PC FAR ou l'Administration la tiennent."
    : "Cette fiche est celle d'un moyen civil : son responsable, le PC opérationnel ou l'Administration la tiennent.";
}

/** Pourquoi ce rôle n'affecte pas un moyen de ce côté : à qui le demander. */
export function assignRefusal(side: Side): string {
  return side === "military"
    ? "L'affectation d'un moyen militaire revient au COIA et au PC FAR : demandez-leur ce moyen."
    : "Ce moyen est civil : c'est le PC opérationnel qui l'affecte. Demandez-le lui.";
}
