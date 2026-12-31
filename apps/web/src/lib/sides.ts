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
import { COLLABORATEURS_CIVILS, RESPONSIBILITY_OF_ROLE, type Role } from "@/lib/roles";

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

/** Le côté dont ce rôle affecte les unités ; le DROIT d'affecter reste celui de la matrice (`unit_assignments:create`). */
export function assignableSides(role: Role): readonly Side[] {
  if (role === "superadmin" || role === "admin") return SIDES;
  return [sideOfRole(role)];
}

/** Le compte qui affecte : son rôle, son droit, et sa région pour la Place d'Armes. */
export interface Assigner {
  role: Role;
  /** `unit_assignments:create`. */
  holds: boolean;
  region?: string;
}

/**
 * Ce compte affecte-t-il cette unité à un incident ? Le droit, puis le côté de
 * l'unité, puis, pour la Place d'Armes, sa région : elle met SES unités à la
 * disposition du PC FAR (miroir de `unit-assignment.ts`).
 */
export function mayAssignUnit(me: Assigner, u: { corps?: string; region?: string }): boolean {
  if (!me.holds || !assignableSides(me.role).includes(sideOfUnit(u))) return false;
  return me.role !== "place_arme" || !u.region || u.region === me.region;
}

/** D'où vient une unité, pour ce compte : il l'affecte, elle est d'une autre région, elle relève d'un côté qu'il n'affecte pas, ou elle sert déjà ici. */
export type UnitGroup = "mine" | "region" | Side | "serving";

/**
 * Des unités classées, réparties selon qui les affecte. Celles que ce compte
 * affecte viennent d'abord ; à défaut, celles de son côté ; celles qui servent
 * déjà l'opération ferment la liste. Un classement unique plaçait en tête des
 * unités qu'il ne peut pas prendre, au-dessus de la « meilleure option ».
 */
export function groupByAssigner<T extends { unit: { id: string; corps?: string; region?: string } }>(
  ranked: readonly T[],
  me: { role: Role; holds: boolean; assigns: (unit: T["unit"]) => boolean },
  serving: ReadonlySet<string> = new Set(),
): { key: UnitGroup; list: T[] }[] {
  const own = sideOfRole(me.role);
  const of = (u: T["unit"]): UnitGroup => (serving.has(u.id) ? "serving" : me.assigns(u) ? "mine" : me.holds && sideOfUnit(u) === own ? "region" : sideOfUnit(u));
  const order: UnitGroup[] = ["mine", "region", own, own === "civil" ? "military" : "civil", "serving"];
  return order.map((key) => ({ key, list: ranked.filter((r) => of(r.unit) === key) })).filter((g) => g.list.length > 0);
}

/**
 * Ce compte tient-il les fiches de ce côté ? Le PC FAR les militaires, le PC
 * opérationnel les civiles ; un responsable tient la sienne, que sa portée désigne.
 */
export function maintainsSide(role: Role, side: Side): boolean {
  return RESPONSIBILITY_OF_ROLE[role] !== undefined || assignableSides(role).includes(side);
}

/** Le PC FAR et le COIA partagent un moyen militaire ; un compte civil ne le peut pas. */
export function mayShareMeans(role: Role, canAssign: boolean): boolean {
  return canAssign && assignableSides(role).includes("military");
}
