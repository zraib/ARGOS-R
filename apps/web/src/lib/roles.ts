// ============================================================================
// ARGOS — rôles de la plateforme (source unique)
// Le type Role et le catalogue des rôles vivent ici pour être partagés par le
// store, la navigation, la gestion des utilisateurs et le sélecteur de rôle,
// sans cycle d'import. Aligné sur l'API/Keycloak (§4.3) : en production, les
// rôles proviennent des claims OIDC.
// ============================================================================

import { NAV_ICONS, FLUX_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";

/** Rôle de session (identique à ROLES côté API — organisation ORSEC, ADR 0040). */
export type Role =
  | "superadmin"
  | "admin"
  | "coia"
  | "strategic"
  | "place_arme"
  | "far_chef"
  | "far_planification"
  | "far_operations"
  | "far_logistique"
  | "pct_chef"
  | "pct_securite"
  | "pct_operations"
  | "pct_logistique"
  | "interieur"
  | "wali"
  | "pco_secretariat"
  | "pco_operations"
  | "pco_logistique"
  | "pco_technique"
  | "pco_communication"
  | "resp_hospital"
  | "resp_field_hospital"
  | "resp_shelter"
  | "resp_morgue"
  | "resp_mobile_morgue"
  | "resp_unit"
  | "resp_equipment";

/**
 * Les rôles rangés dans l'ordre de la chaîne : la station, le commandement
 * militaire, le PC FAR qu'il active, le PC tactique sur le terrain, puis les
 * collaborateurs civils (le Ministère de l'Intérieur, le Wali et le PC
 * opérationnel), et les responsables d'une entité. Tout écran qui liste les
 * rôles les groupe ainsi.
 */
export const ROLE_GROUPS = [
  { key: "station", roles: ["superadmin", "admin"] },
  { key: "commandement", roles: ["coia", "strategic", "place_arme"] },
  { key: "far", roles: ["far_chef", "far_planification", "far_operations", "far_logistique"] },
  { key: "pct", roles: ["pct_chef", "pct_securite", "pct_operations", "pct_logistique"] },
  { key: "interieur", roles: ["interieur", "wali"] },
  { key: "pco", roles: ["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"] },
  { key: "responsables", roles: ["resp_hospital", "resp_field_hospital", "resp_shelter", "resp_morgue", "resp_mobile_morgue", "resp_unit", "resp_equipment"] },
] as const satisfies readonly { key: string; roles: readonly Role[] }[];

export type RoleGroupKey = (typeof ROLE_GROUPS)[number]["key"];

/** Tous les rôles, dans l'ordre d'affichage. */
export const ROLES: Role[] = ROLE_GROUPS.flatMap((g) => [...g.roles]);

/** Le rôle existe-t-il encore ? Un onglet resté ouvert peut porter un nom d'avant l'ADR 0040. */
export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as string[]).includes(v);
}

/** Le groupe de l'organigramme où se range un rôle. */
export function roleGroupOf(role: Role): RoleGroupKey {
  return ROLE_GROUPS.find((g) => (g.roles as readonly Role[]).includes(role))!.key;
}

/** Les groupes réduits aux rôles donnés (groupes vides retirés). */
export function groupRoles(roles: readonly Role[]): { key: RoleGroupKey; roles: Role[] }[] {
  return ROLE_GROUPS.map((g) => ({ key: g.key, roles: g.roles.filter((r) => roles.includes(r)) as Role[] })).filter((g) => g.roles.length > 0);
}

/** Icône (tracé SVG) associée à chaque rôle — sert au sélecteur en tuiles. */
export const ROLE_ICONS: Record<Role, string> = {
  superadmin: UI_ICONS.shield,
  admin: NAV_ICONS.settings,
  coia: NAV_ICONS.dispatch,
  strategic: NAV_ICONS.cmd,
  place_arme: UI_ICONS.shield,
  interieur: UI_ICONS.scale,
  wali: UI_ICONS.users,
  pco_secretariat: NAV_ICONS.reports,
  pco_operations: KPI_ICONS.units,
  pco_logistique: NAV_ICONS.res,
  pco_technique: NAV_ICONS.analytics,
  pco_communication: NAV_ICONS.comms,
  pct_chef: NAV_ICONS.dispatch,
  pct_securite: UI_ICONS.key,
  pct_operations: FLUX_ICONS.activity,
  pct_logistique: NAV_ICONS.res,
  far_chef: UI_ICONS.flag,
  far_planification: NAV_ICONS.plans,
  far_operations: FLUX_ICONS.activity,
  far_logistique: NAV_ICONS.res,
  resp_hospital: NAV_ICONS.hospitals,
  resp_field_hospital: NAV_ICONS.triage,
  resp_shelter: NAV_ICONS.shelters,
  resp_morgue: NAV_ICONS.morgue,
  resp_mobile_morgue: NAV_ICONS.morgue,
  resp_unit: NAV_ICONS.units,
  resp_equipment: NAV_ICONS.dis,
};

/**
 * Rôles qu'un créateur a le droit d'attribuer (§ gestion des utilisateurs) :
 * - le Super Administrateur peut créer tous les rôles, y compris superadmin/admin ;
 * - l'Administrateur peut créer tous les rôles SAUF superadmin et admin.
 * Tout autre rôle ne peut créer personne.
 */
export function assignableRoles(creator: Role): Role[] {
  if (creator === "superadmin") return ROLES;
  if (creator === "admin") return ROLES.filter((r) => r !== "superadmin" && r !== "admin");
  return [];
}

/** Un créateur peut-il gérer des utilisateurs (ouvrir l'écran de gestion) ? */
export function canManageUsers(role: Role): boolean {
  return role === "superadmin" || role === "admin";
}

/**
 * Un Super Administrateur peut cocher plusieurs rôles ; un Administrateur ne
 * peut en attribuer qu'un seul à l'utilisateur créé.
 */
export function canAssignMultipleRoles(creator: Role): boolean {
  return creator === "superadmin";
}

/** Seul le Super Administrateur peut forcer l'activation / gérer les rôles-fonctionnalités. */
export function isSuperAdmin(role: Role): boolean {
  return role === "superadmin";
}

/**
 * Mode édition de la carte (poser, déplacer, retirer les postes d'une
 * opération) — miroir de `map_edit`, que la matrice serveur n'accorde à
 * personne : seul le joker du Super Administrateur le détient.
 */
export function canEditMap(role: Role): boolean {
  return role === "superadmin";
}

// ---------------------------------------------------------------------------
// Responsabilités opérationnelles (miroir de shared/responsibilities.ts côté API)
// Sert UNIQUEMENT à composer l'interface d'affectation. Le cantonnement réel
// est appliqué par l'API (ScopeGuard) — jamais par le frontend.
// ---------------------------------------------------------------------------

export const RESPONSIBILITY_KINDS = ["hospital", "field_hospital", "unit", "shelter", "morgue", "equipment"] as const;

export type ResponsibilityKind = (typeof RESPONSIBILITY_KINDS)[number];

/** Entités affectées à un compte, une par nature de responsabilité. */
export type Assignments = Partial<Record<ResponsibilityKind, string>> & {
  /** Une deuxième entité de la même nature, et le rôle qui la tient (ADR 0058). */
  second?: { role: Role; id: string };
};

/** Une entité tenue, et le rôle qui la tient. */
export interface Charge {
  role: Role;
  kind: ResponsibilityKind;
  id: string;
}

/** Rôle → nature d'entité dont il répond. Absent = rôle non rattaché. */
export const RESPONSIBILITY_OF_ROLE: Partial<Record<Role, ResponsibilityKind>> = {
  resp_hospital: "hospital",
  resp_field_hospital: "field_hospital",
  resp_unit: "unit",
  resp_shelter: "shelter",
  resp_morgue: "morgue",
  resp_mobile_morgue: "morgue",
  resp_equipment: "equipment",
};

/** Un site mortuaire revient au responsable de son type : fixe ou mobile. */
export const MORGUE_TYPE_OF_ROLE: Partial<Record<Role, "fixed" | "mobile">> = {
  resp_morgue: "fixed",
  resp_mobile_morgue: "mobile",
};

// ---------------------------------------------------------------------------
// Rattachements de PORTÉE (miroir de SCOPE_KEYS / ROLE_SCOPE_KEY côté API).
// Le formulaire de compte ne pouvait pas proposer de région : ce miroir ne
// connaissait que les entités, si bien que l'API refusait chaque wali créé
// depuis l'écran — faute de région — sans que l'écran ait pu la demander.
// ---------------------------------------------------------------------------

/** Clés de rattachement qui définissent un périmètre, non une entité. */
export const SCOPE_KEYS = ["region", "incident"] as const;

export type ScopeKey = (typeof SCOPE_KEYS)[number];

/**
 * Rôle → périmètre qu'il porte : la région pour la Place d'Armes, le Wali et le
 * PC opérationnel, une opération pour le PC FAR, le PC tactique et les
 * responsables qu'on déploie. Absent = aucun périmètre à saisir.
 */
export const ROLE_SCOPE_KEY: Partial<Record<Role, ScopeKey>> = {
  wali: "region",
  place_arme: "region",
  pco_secretariat: "region",
  pco_operations: "region",
  pco_logistique: "region",
  pco_technique: "region",
  pco_communication: "region",
  // Le COIA active un PC FAR pour un incident ou une mission : il est déployé dessus.
  far_chef: "incident",
  far_planification: "incident",
  far_operations: "incident",
  far_logistique: "incident",
  pct_chef: "incident",
  pct_securite: "incident",
  pct_operations: "incident",
  pct_logistique: "incident",
  resp_shelter: "incident",
  resp_equipment: "incident",
};

/**
 * Périmètres exigés DÈS la création : la région. L'incident, lui, vient du
 * déploiement, geste distinct et tracé — on ne le saisit pas au formulaire.
 */
export function mandatoryScopeKeysOf(roles: readonly Role[]): ScopeKey[] {
  const keys = new Set<ScopeKey>();
  for (const r of roles) if (ROLE_SCOPE_KEY[r] === "region") keys.add("region");
  return [...keys];
}

/**
 * Autorités CIVILES : pas de grade militaire. Le formulaire masque le champ et
 * l'API refuse la valeur — le masquage n'est qu'un confort.
 */
export const CIVIL_ROLES: readonly Role[] = ["interieur", "wali"];

export function isCivil(roles: readonly Role[]): boolean {
  return roles.some((r) => CIVIL_ROLES.includes(r));
}

/** Entités affectées à un compte, une par nature de responsabilité — et sa région s'il en porte une. */
export type ScopedAssignments = Assignments & { region?: string; incident?: string };

/** Natures d'entité à affecter pour cet ensemble de rôles (sans doublon). */
export function requiredAssignments(roles: readonly Role[]): ResponsibilityKind[] {
  const kinds: ResponsibilityKind[] = [];
  for (const r of roles) {
    const kind = RESPONSIBILITY_OF_ROLE[r];
    if (kind && !kinds.includes(kind)) kinds.push(kind);
  }
  return kinds;
}

/** Tout ce que ce compte tient (miroir de l'API) : une entité par nature, et `second` s'il en tient deux de la même. */
export function chargesOf(roles: readonly Role[], assignments: Assignments | undefined): Charge[] {
  if (!assignments) return [];
  const { second } = assignments;
  const out: Charge[] = [];
  for (const kind of requiredAssignments(roles)) {
    const holders = roles.filter((r) => RESPONSIBILITY_OF_ROLE[r] === kind);
    const id = assignments[kind];
    if (id) out.push({ role: holders.find((r) => r !== second?.role) ?? holders[0], kind, id });
    if (second && holders.includes(second.role)) out.push({ role: second.role, kind, id: second.id });
  }
  return out;
}

/** La deuxième entité telle que le formulaire de compte la saisit : un rôle de responsable, et son entité. */
export interface SecondEntity {
  role: Role;
  id: string;
}

/** Les rôles de responsable d'un ensemble de rôles. */
export function responsibleRoles(roles: readonly Role[]): Role[] {
  return roles.filter((r) => RESPONSIBILITY_OF_ROLE[r]);
}

/**
 * Deux rôles qui se partagent une nature (morgue fixe et morgue mobile) : le
 * second des deux, qui demande sa propre entité.
 */
export function sharedSecondRole(roles: readonly Role[]): Role | null {
  const resp = responsibleRoles(roles);
  if (resp.length !== 2 || RESPONSIBILITY_OF_ROLE[resp[0]] !== RESPONSIBILITY_OF_ROLE[resp[1]]) return null;
  return resp.find((r) => r === "resp_mobile_morgue") ?? resp[1];
}

/** Ajoute la deuxième entité aux rôles et aux affectations d'un compte, sous la forme que l'API attend (ADR 0058). */
export function withSecond<A extends Assignments>(roles: readonly Role[], assignments: A, second: SecondEntity): { roles: Role[]; assignments: A } {
  const kind = RESPONSIBILITY_OF_ROLE[second.role];
  if (!kind) return { roles: [...roles], assignments };
  const held = requiredAssignments(roles).includes(kind);
  return {
    roles: roles.includes(second.role) ? [...roles] : [...roles, second.role],
    assignments: held ? { ...assignments, second } : { ...assignments, [kind]: second.id },
  };
}

/** Les collaborateurs civils : le Ministère de l'Intérieur, le Wali et le PC opérationnel (miroir de l'API). */
export const COLLABORATEURS_CIVILS: readonly Role[] = ROLE_GROUPS.filter((g) => g.key === "interieur" || g.key === "pco").flatMap((g) => [...g.roles]);
