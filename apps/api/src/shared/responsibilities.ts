// ============================================================================
// ARGOS — responsabilités opérationnelles et rattachement (ABAC)
//
// Le RBAC répond à « CE rôle a-t-il le droit de faire CETTE action ? ».
// Il ne répond pas à « SUR QUELLE entité ? ». C'est l'objet de ce fichier :
// rattacher un compte de responsable à l'entité précise dont il répond
// (SON hôpital, SON unité, SON abri, SA morgue, SON parc d'équipement).
//
// Sans ce rattachement, « Responsable Hôpital » signifierait « peut modifier
// n'importe lequel des hôpitaux » — inacceptable sur une plateforme de
// commandement. Les deux contrôles se composent :
//   RBAC   (PermissionsGuard) : le rôle détient-il la permission ?
//   ABAC   (ScopeGuard)       : l'entité visée est-elle bien la sienne ?
// ============================================================================

import type { Role } from "@/shared/permissions";

/** Natures d'entité qu'un responsable peut piloter. */
export const RESPONSIBILITY_KINDS = ["hospital", "field_hospital", "unit", "shelter", "morgue", "equipment"] as const;

export type ResponsibilityKind = (typeof RESPONSIBILITY_KINDS)[number];

/** Libellés français (interface d'administration). */
export const RESPONSIBILITY_LABELS: Record<ResponsibilityKind, string> = {
  hospital: "Hôpital militaire",
  field_hospital: "Hôpital de campagne",
  unit: "Unité",
  shelter: "Abri",
  morgue: "Morgue",
  equipment: "Parc d'équipement",
};

/**
 * Rôle → nature d'entité dont il est responsable. Un rôle absent de cette
 * table (superadmin, admin, cellules des trois PC…) n'est rattaché à rien : son accès
 * est gouverné par le seul RBAC, sans restriction de périmètre.
 */
export const ROLE_RESPONSIBILITY: Partial<Record<Role, ResponsibilityKind>> = {
  resp_hospital: "hospital",
  resp_field_hospital: "field_hospital",
  resp_unit: "unit",
  resp_shelter: "shelter",
  // Une morgue mobile est un site mortuaire : même nature, même portée. Le type
  // du site (fixe ou mobile) est vérifié à l'affectation (`MORGUE_TYPE_OF_ROLE`).
  resp_morgue: "morgue",
  resp_mobile_morgue: "morgue",
  resp_equipment: "equipment",
};

/** Le type de site mortuaire que ce rôle tient : l'un est un bâtiment, l'autre se déplace. */
export const MORGUE_TYPE_OF_ROLE: Partial<Record<Role, "fixed" | "mobile">> = {
  resp_morgue: "fixed",
  resp_mobile_morgue: "mobile",
};

/**
 * Entités affectées à un compte, une par nature, et `second` s'il en tient deux de la même.
 * Exemple : `{ hospital: "H4", unit: "U2" }` pour un compte cumulant deux
 * responsabilités.
 *
 * DEUX RATTACHEMENTS NON-ENTITÉ (lot V-1) s'y ajoutent, parce que tous les
 * rôles ne répondent pas d'une entité :
 *
 *  • `region`   — le commandant de place d'armes, le wali et les cellules du
 *                 PC opérationnel répondent d'un TERRITOIRE, pas d'un
 *                 établissement. La place d'armes était
 *                 rattachée à une ville avec un rayon de 40 km ; l'état-major a
 *                 tranché pour la région, comme le wali — un seul rattachement,
 *                 un seul titulaire par région, et une visibilité qui suit le
 *                 découpage administratif plutôt qu'un cercle sur la carte ;
 *  • `incident` — le PC FAR et le PC tactique répondent d'UNE
 *                 OPÉRATION : le COIA active un PC FAR pour un incident ou une
 *                 mission. Un seul incident à la fois : réaffecter remplace.
 *
 * Ils vivent ici et non dans une table à part parce qu'ils répondent à la même
 * question que les autres — « de quoi ce compte répond-il ? » — et qu'ils sont
 * résolus par le même chemin (`resolveScope`), à chaque requête.
 */
export type Assignments = Partial<Record<ResponsibilityKind, string>> & {
  /** Région administrative (wali, place d'armes, PC opérationnel) — valeur canonique de `REGIONS_MA`. */
  region?: string;
  /** Incident sur lequel le compte est déployé (PC tactique, PC FAR). Un seul. */
  incident?: string;
  /**
   * Une deuxième entité de la MÊME nature : un second abri, ou la morgue mobile
   * d'un responsable de morgue fixe (ADR 0058). De natures différentes, chacune
   * a déjà sa clé ci-dessus.
   */
  second?: { role: Role; id: string };
};

/** Une entité tenue, et le rôle qui la tient. */
export interface Charge {
  role: Role;
  kind: ResponsibilityKind;
  id: string;
}

/**
 * Tout ce que ce compte tient, dans l'ordre où son espace le propose. La clé
 * d'une nature va au premier rôle qui la porte, `second` à celui qu'il nomme.
 */
export function chargesOf(roles: readonly Role[], assignments: Assignments | undefined): Charge[] {
  if (!assignments) return [];
  const { second } = assignments;
  const out: Charge[] = [];
  for (const kind of requiredAssignments(roles)) {
    const holders = roles.filter((r) => ROLE_RESPONSIBILITY[r] === kind);
    const id = assignments[kind];
    if (id) out.push({ role: holders.find((r) => r !== second?.role) ?? holders[0], kind, id });
    if (second && holders.includes(second.role)) out.push({ role: second.role, kind, id: second.id });
  }
  return out;
}

/** Deux rôles de responsable : deux entités à tenir, pas deux fonctions à cumuler. */
export function holdsTwoEntities(roles: readonly Role[]): boolean {
  return roles.length === 2 && roles.every((r) => ROLE_RESPONSIBILITY[r] !== undefined);
}

/** Ce qui reste des entités d'un compte quand ses rôles changent : celles que tient un rôle gardé. */
export function keptBy(roles: readonly Role[], before: readonly Role[], assignments: Assignments | undefined): Assignments | undefined {
  if (!assignments) return undefined;
  const { region, incident } = assignments;
  const out: Assignments = { ...(region ? { region } : {}), ...(incident ? { incident } : {}) };
  for (const c of chargesOf(before, assignments).filter((c) => roles.includes(c.role))) {
    if (out[c.kind]) out.second = { role: c.role, id: c.id };
    else out[c.kind] = c.id;
  }
  return out;
}

/** Ce compte tient-il cette entité, active ou non ? */
export function holdsEntity(roles: readonly Role[], assignments: Assignments | undefined, kind: ResponsibilityKind, id: string): boolean {
  return chargesOf(roles, assignments).some((c) => c.kind === kind && c.id === id);
}

/**
 * La portée d'une session : l'entité qu'elle tient EN CE MOMENT prend la clé de
 * sa nature, et l'autre passe dans `second`. L'entité demandée vient du jeton,
 * mais elle ne vaut que si le registre la confirme ; réaffectée ailleurs, la
 * session retombe sur la première.
 */
export function assignmentsAt(roles: readonly Role[], assignments: Assignments | undefined, role: Role, entity?: string): Assignments | undefined {
  const held = chargesOf(roles, assignments);
  const mine = held.filter((c) => c.role === role);
  const now = mine.find((c) => c.id === entity) ?? mine[0];
  if (!now || !assignments || assignments[now.kind] === now.id) return assignments;
  const other = held.find((c) => c.kind === now.kind && c.id !== now.id);
  return { ...assignments, [now.kind]: now.id, second: other && { role: other.role, id: other.id } };
}

/** Le PC FAR : son chef et ses trois cellules. */
export const FAR_ROLES: readonly Role[] = ["far_chef", "far_planification", "far_operations", "far_logistique"];
/** Le PC tactique : son chef et ses trois équipes. */
export const PCT_ROLES: readonly Role[] = ["pct_chef", "pct_securite", "pct_operations", "pct_logistique"];

/**
 * Les collaborateurs CIVILS d'une plateforme militaire : le Ministère de
 * l'Intérieur, le Wali et le PC opérationnel que le Wali dirige. Ils déclarent,
 * demandent un concours et rendent compte ; ils n'ordonnent, n'affectent et ne
 * déploient aucun moyen militaire.
 */
export const COLLABORATEURS_CIVILS: readonly Role[] = [
  "interieur", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication",
];

/** Ce rôle siège-t-il au PC FAR ? */
export function isFarRole(role: Role): boolean {
  return FAR_ROLES.includes(role);
}

/** Ce rôle est-il celui d'un collaborateur civil ? */
export function isCollaborateurCivil(role: Role): boolean {
  return COLLABORATEURS_CIVILS.includes(role);
}

/**
 * Qui envoie QUI sur une opération (doctrine et réponses du commandement, 31
 * décembre 2026). Le COIA désigne tout le monde au PC FAR et installe en même
 * temps le PC tactique, avec son chef. Celui-ci complète ses équipes ; le chef
 * du PC FAR installe un PC tactique de plus quand une zone le demande. Tous deux
 * appellent l'abri et le parc dont l'opération a besoin. Aucun civil n'y figure. L'administration garde la main sur tous les comptes.
 */
const DEPLOIE: Partial<Record<Role, readonly Role[]>> = {
  coia: [...FAR_ROLES, ...PCT_ROLES, "resp_shelter", "resp_equipment"],
  far_chef: [...PCT_ROLES, "resp_shelter", "resp_equipment"],
  pct_chef: ["pct_securite", "pct_operations", "pct_logistique", "resp_shelter", "resp_equipment"],
};

/** Ce rôle peut-il déployer, ou retirer, un compte qui tient l'un de ces rôles ? */
export function mayDeploy(actor: Role, target: readonly Role[]): boolean {
  if (actor === "superadmin" || actor === "admin") return true;
  return target.some((r) => DEPLOIE[actor]?.includes(r));
}

/**
 * Les autorités d'une région : le wali et le commandant de place d'armes.
 * Prévenues, avec le PC opérationnel, à la déclaration de tout incident sur
 * leur territoire.
 */
export const REGIONAL_AUTHORITY_ROLES: readonly Role[] = ["wali", "place_arme"];
/**
 * Rôles dont le titulaire est UNIQUE sur son territoire : une région n'a qu'un
 * wali et qu'un commandant de place d'armes. Affecter un second est une erreur
 * de saisie, pas une nuance — l'API la refuse.
 */
export const UNIQUE_PER_REGION_ROLES: readonly Role[] = REGIONAL_AUTHORITY_ROLES;

/**
 * Autorités CIVILES : elles n'ont pas de grade militaire. Un grade saisi pour
 * un wali est une erreur ; le compte le refuse plutôt que de l'afficher. Les
 * cellules du PC opérationnel n'y sont pas : la Protection civile et la Sûreté
 * nationale y siègent, avec leurs grades.
 */
export const CIVIL_ROLES: readonly Role[] = ["interieur", "wali"];

// --- RATTACHEMENTS DE PORTÉE (lot V-1) --------------------------------------
// Une entité se commande ; un territoire ou une opération se COUVRE. Ces deux
// clés répondent donc à la même question que les natures ci-dessus —
// « de quoi ce compte répond-il ? » — mais ne désignent pas un établissement.
// Elles sont traitées à part parce qu'elles n'obéissent pas à `ScopeGuard`
// (qui compare une entité visée) mais au `VisibilityService` (qui filtre une
// liste).

/** Clés de rattachement qui définissent un PÉRIMÈTRE, non une entité. */
export const SCOPE_KEYS = ["region", "incident"] as const;

export type ScopeKey = (typeof SCOPE_KEYS)[number];

/** Libellés français (interface d'administration). */
export const SCOPE_LABELS: Record<ScopeKey, string> = {
  region: "Région administrative",
  incident: "Incident de déploiement",
};

/**
 * Rôle → périmètre qu'il peut porter. Un rôle absent voit selon les seules
 * règles de son rôle (global pour l'état-major, par entité pour les
 * responsables d'hôpital, d'unité et de morgue).
 *
 * `resp_shelter` et `resp_equipment` y figurent AVEC un incident : contrairement
 * à l'hôpital ou l'unité qui servent plusieurs opérations à la fois, l'abri et
 * le parc sont armés pour une opération donnée. Ils cumulent donc les deux
 * rattachements — leur entité ET leur déploiement.
 */
export const ROLE_SCOPE_KEY: Partial<Record<Role, ScopeKey>> = {
  place_arme: "region",
  wali: "region",
  // Le PC opérationnel siège à la wilaya : il suit toutes les opérations de la
  // région, et garde donc sous les yeux l'incident qu'il vient de déclarer.
  pco_secretariat: "region",
  pco_operations: "region",
  pco_logistique: "region",
  pco_technique: "region",
  pco_communication: "region",
  // Le COIA active un PC FAR « pour un incident ou mission » (doctrine du
  // commandement) : il est déployé dessus, comme le PC tactique qu'il commande.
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
 * Périmètres EXIGÉS dès la création du compte.
 *
 * La région en fait partie : un wali, une place d'armes, une cellule du PC
 * opérationnel sans région ne voit
 * RIEN (règle du default-deny), ce qui se lit comme une panne plutôt que comme
 * un oubli d'administration. Mieux vaut refuser le compte que livrer un écran
 * vide.
 *
 * L'incident n'en fait PAS partie : on crée un chef de PC bien avant de le déployer,
 * et le déploiement est un acte distinct, tracé (lot V-2).
 */
const MANDATORY_SCOPE_KEYS: readonly ScopeKey[] = ["region"];

/** Périmètres que cet ensemble de rôles peut porter (sans doublon). */
export function scopeKeysOf(roles: readonly Role[]): ScopeKey[] {
  const keys = new Set<ScopeKey>();
  for (const r of roles) {
    const k = ROLE_SCOPE_KEY[r];
    if (k) keys.add(k);
  }
  return [...keys];
}

/** Parmi eux, ceux sans lesquels le compte serait aveugle. */
export function mandatoryScopeKeysOf(roles: readonly Role[]): ScopeKey[] {
  return scopeKeysOf(roles).filter((k) => MANDATORY_SCOPE_KEYS.includes(k));
}

/**
 * Rôles cantonnés à UN incident — les « postes déployables ».
 *
 * DÉRIVÉE de `ROLE_SCOPE_KEY`, jamais recopiée. Une seconde liste tenue à la
 * main finirait par diverger, et la divergence serait silencieuse ET grave :
 * un rôle déployable absent de la liste de visibilité pourrait être affecté à
 * un incident sans être cantonné à lui — l'inverse exact de ce que le
 * déploiement doit garantir.
 */
export const DEPLOYABLE_ROLES: readonly Role[] = (Object.keys(ROLE_SCOPE_KEY) as Role[]).filter(
  (r) => ROLE_SCOPE_KEY[r] === "incident",
);

/** Rôles qui répondent d'une région — dérivée de la même table, pour la même raison. */
export const REGIONAL_ROLES: readonly Role[] = (Object.keys(ROLE_SCOPE_KEY) as Role[]).filter(
  (r) => ROLE_SCOPE_KEY[r] === "region",
);

/** Ce rôle occupe-t-il un poste qu'on déploie sur une opération ? */
export function isDeployableRole(role: Role): boolean {
  return ROLE_SCOPE_KEY[role] === "incident";
}

/** Garde de type : la valeur est-elle une clé de périmètre connue ? */
export function isScopeKey(v: unknown): v is ScopeKey {
  return typeof v === "string" && (SCOPE_KEYS as readonly string[]).includes(v);
}

/** Nature d'entité pilotée par ce rôle, ou `undefined` s'il n'est pas responsable. */
export function responsibilityOfRole(role: Role): ResponsibilityKind | undefined {
  return ROLE_RESPONSIBILITY[role];
}

/** Le rôle exige-t-il qu'une entité lui soit affectée ? */
export function roleRequiresAssignment(role: Role): boolean {
  return ROLE_RESPONSIBILITY[role] !== undefined;
}

/** Natures d'entité à affecter pour cet ensemble de rôles (sans doublon). */
export function requiredAssignments(roles: readonly Role[]): ResponsibilityKind[] {
  const kinds = new Set<ResponsibilityKind>();
  for (const r of roles) {
    const kind = ROLE_RESPONSIBILITY[r];
    if (kind) kinds.add(kind);
  }
  return [...kinds];
}

/** Garde de type : la valeur est-elle une nature de responsabilité connue ? */
export function isResponsibilityKind(v: unknown): v is ResponsibilityKind {
  return typeof v === "string" && (RESPONSIBILITY_KINDS as readonly string[]).includes(v);
}

/**
 * Qui tient quoi : le titulaire d'une entité — son responsable désigné
 * (ADR 0035) ou, à défaut, le compte qui lui est rattaché (hôpital, unité,
 * abri, morgue, parc) — ou d'un poste déployé sur un incident (`kind: "incident"`,
 * `entityId` = identifiant de l'incident). Sert la fiche d'une entité et la
 * carte, qui montrent le titulaire et son état de connexion — l'état, lui,
 * vient du flux de présence, jamais d'ici.
 */
export interface Responsible {
  kind: ResponsibilityKind | "incident";
  entityId: string;
  role: Role;
  matricule: string;
  nom: string;
  grade?: string;
}
