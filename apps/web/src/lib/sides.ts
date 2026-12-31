// ============================================================================
// IRIS — militaire ou civil : de quel côté est un moyen (miroir de l'API)
//
// Les règles sont celles du serveur (`apps/api/src/shared/sides.ts`), qui
// tranche seul ; l'écran ne fait que les redire pour marquer un moyen et ne pas
// montrer un geste qui serait refusé. `lib/__tests__/sides.test.ts` reprend les
// cas du serveur : les deux doivent dire la même chose.
//
// Un moyen dont le côté n'est pas connu est tenu pour MILITAIRE : se tromper
// dans ce sens cache un moyen, se tromper dans l'autre en révèle un.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { COLLABORATEURS_CIVILS, type Role } from "@/lib/roles";

type Schemas = components["schemas"];

export const SIDES = ["military", "civil"] as const;
export type Side = (typeof SIDES)[number];

export type MeansShare = Schemas["MeansShare"];
export type MeansKind = MeansShare["kind"];

/** Les corps que commande le PC opérationnel : Protection civile, Sûreté nationale, Forces auxiliaires. */
const CIVIL_CORPS: readonly string[] = ["pc", "dgsn", "fa"];

export function sideOfUnit(u: { corps?: string } | undefined): Side {
  return u?.corps && CIVIL_CORPS.includes(u.corps) ? "civil" : "military";
}

/** Un hôpital, fixe ou de campagne : « mil » et « mil_field » sont ceux des FAR. */
export function sideOfHospital(h: { kind?: string }): Side {
  return h.kind?.startsWith("mil") ? "military" : "civil";
}

export function sideOfShelter(s: { side?: Side }): Side {
  return s.side ?? "civil";
}

/** Un site mortuaire : ce que dit sa fiche, sinon l'hôpital qui l'abrite, sinon sa nature (une morgue mobile est celle des FAR). */
export function sideOfMorgue(
  m: { side?: Side; hospitalId?: string | null; kind?: string },
  hospitals: readonly { id: string; kind?: string }[],
): Side {
  if (m.side) return m.side;
  const host = m.hospitalId ? hospitals.find((h) => h.id === m.hospitalId) : undefined;
  if (host) return sideOfHospital(host);
  return m.kind === "mobile" ? "military" : "civil";
}

/** À la Gendarmerie Royale on adresse une demande, que sa hiérarchie accepte ou non ; aux autres, un ordre. */
export function isRequested(u: { corps?: string } | undefined): boolean {
  return u?.corps === "gr";
}

/** Le côté de celui qui demande ou qui répond, dans la file des besoins. */
export function sideOfRole(role: Role): Side {
  return COLLABORATEURS_CIVILS.includes(role) ? "civil" : "military";
}

/** Le côté dont ce rôle affecte les unités ; le DROIT d'affecter reste celui de la matrice (`assignments:create`). */
export function assignableSides(role: Role): readonly Side[] {
  if (role === "superadmin" || role === "admin") return SIDES;
  return [sideOfRole(role)];
}

/** Le PC FAR et le COIA partagent un moyen militaire ; un compte civil ne le peut pas. */
export function mayShareMeans(role: Role, canAssign: boolean): boolean {
  return canAssign && assignableSides(role).includes("military");
}
