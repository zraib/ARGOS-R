// ============================================================================
// ARGOS — catalogue de permissions et rôles (RBAC)
//
// Source de vérité : ce fichier (ADR 0040). `docs/roles-et-droits.md` en est la
// lecture en clair. Une permission est un couple `fonctionnalité:action`.
//
// Notation de la matrice :
//   V  = visualiser      A  = ajouter
//   M  = modifier        Ar = archiver
//   cellule vide = aucun droit sur cette fonctionnalité (default-deny)
//
// SUPPRESSION : personne ne supprime, sauf le Super Administrateur. Les rôles
// ne disposent au mieux que d'`archive` ; l'action `delete` n'est accordée
// qu'via le joker `*` du superadmin. Voir docs/04-securite.md.
// ============================================================================

/** Actions possibles sur une fonctionnalité. */
export const ACTIONS = ["view", "create", "update", "archive", "delete"] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Fonctionnalités de la matrice (21). Les clés sont en anglais (convention du
 * dépôt) ; les libellés français correspondent aux lignes du tableur.
 */
export const MATRIX_FEATURES = [
  "dashboard",      // Tableau de bord général
  "dash_incident",  // Tableau de Bord Incident
  "dash_hospital",  // Tableau de Bord Hôpital
  "dash_shelter",   // Tableau de Bord Abri
  "dash_morgue",    // Tableau de Bord Morgue
  "dash_unit",      // Tableau de bord Unité
  "map",            // Carte
  "incidents",      // Incident
  "subincidents",   // Sous-incidents
  "victims",        // Bilan des victimes (décédés, blessés, disparus)
  "hospinet",       // Hospinet
  "shelters",       // Abri
  "morgue",         // Morgue
  "units",          // Unité (l'entité dont un responsable a la charge)
  "equipment",      // Gestion Équipement
  "teams",          // Unités / Équipes (annuaire)
  "comms",          // Centre de communication
  "reports",        // Rapports d'incidents
  "analytics",      // Analytique
  "assistant",      // Assistant IA
  "users",          // Gestion des utilisateurs
  "settings",       // Paramètres
] as const;

/**
 * Modules de l'application ABSENTS de la matrice. Leurs dotations sont celles
 * d'avant la matrice, conservées telles quelles pour ne rien casser — À
 * ARBITRER : soit les ajouter au tableur, soit les fermer (default-deny).
 */
export const LEGACY_FEATURES = [
  "dispatch",   // Répartiteur
  "triage",     // Triage de masse
  "ics",        // Formulaires ICS
  "damage",     // Évaluation des dommages
  "orsec",      // Tableau ORSEC
  "plans",      // Plans
  "personnel",  // Roster du personnel
  "workorders", // Bons de travail
  "seismic",    // Sismologie / météo
  "audit",      // Journal d'audit
  "aviation",   // Suivi aérien (feux de forêt) — absent de la matrice, à arbitrer
  "nrbc",       // Capacité NRBC (panache chimique) — absent de la matrice, à arbitrer
  "missions",   // Boucles opérationnelles (ordres, demandes, transferts) — à arbitrer
  "tracking",   // Traceurs GPS FMC920 (lot N-2) — absent de la matrice, à arbitrer
  "comms_admin", // Administration des canaux (lot COMMS) — absent de la matrice, à arbitrer
  // Mode édition de la carte (lot #12) : poser, déplacer et retirer les postes
  // d'une opération. AUCUNE ligne dans la matrice, à dessein : seul le joker du
  // Super Administrateur l'accorde — l'Administrateur ne l'hérite pas.
  "map_edit",
] as const;

export const FEATURES = [...MATRIX_FEATURES, ...LEGACY_FEATURES] as const;
export type Feature = (typeof FEATURES)[number];

/** Libellés français des fonctionnalités (interface d'administration). */
export const FEATURE_LABELS: Record<Feature, string> = {
  dashboard: "Tableau de bord général",
  dash_incident: "Tableau de bord Incident",
  dash_hospital: "Tableau de bord Hôpital",
  dash_shelter: "Tableau de bord Abri",
  dash_morgue: "Tableau de bord Morgue",
  dash_unit: "Tableau de bord Unité",
  map: "Carte",
  incidents: "Incident",
  subincidents: "Sous-incidents",
  victims: "Bilan des victimes",
  hospinet: "Hospinet",
  shelters: "Abri",
  morgue: "Morgue",
  units: "Unité",
  equipment: "Gestion Équipement",
  teams: "Unités / Équipes",
  comms: "Centre de communication",
  reports: "Rapports d'incidents",
  analytics: "Analytique",
  assistant: "Assistant IA",
  users: "Gestion des utilisateurs",
  settings: "Paramètres",
  dispatch: "Répartiteur",
  triage: "Triage de masse",
  ics: "Formulaires ICS",
  damage: "Évaluation des dommages",
  orsec: "Tableau ORSEC",
  plans: "Plans",
  personnel: "Personnel",
  workorders: "Bons de travail",
  seismic: "Sismologie & météo",
  audit: "Journal d'audit",
  aviation: "Suivi aérien",
  nrbc: "NRBC",
  missions: "Missions (boucles opérationnelles)",
  tracking: "Traceurs GPS (FMC920)",
  comms_admin: "Administration des canaux",
  map_edit: "Édition de la carte (postes d'opération)",
};

export type Permission = `${Feature}:${Action}`;

// Mêmes valeurs que `Permission`, mais NOMMÉES pour le contrat des réponses :
// TypeScript ne garde pas le nom d'un gabarit déplié en union, l'intersection
// avec `string` le lui fait garder — le schéma OpenAPI y renvoie alors au lieu
// de recopier l'énumération.
/** Une permission (`fonctionnalité:action`). */
export type PermissionName = Permission & string;

/** Toutes les permissions existantes (produit fonctionnalités × actions). */
export const PERMISSIONS: Permission[] = FEATURES.flatMap((f) =>
  ACTIONS.map((a) => `${f}:${a}` as Permission),
);

// ---------------------------------------------------------------------------
// Rôles
// ---------------------------------------------------------------------------

export const ROLES = [
  "superadmin",
  "admin",
  "strategic",
  "place_arme",
  // Direction stratégique du dispositif ORSEC.
  "wali",
  // PC opérationnel : tient la région.
  "pco_secretariat",
  "pco_operations",
  "pco_logistique",
  "pco_technique",
  "pco_communication",
  // PC tactique : conduit une opération.
  "pct_chef",
  "pct_securite",
  "pct_operations",
  "pct_logistique",
  // PC FAR : les moyens militaires de cette opération.
  "far_chef",
  "far_planification",
  "far_operations",
  "far_logistique",
  // Responsables d'une entité.
  "resp_hospital",
  "resp_field_hospital",
  "resp_shelter",
  "resp_morgue",
  "resp_mobile_morgue",
  "resp_unit",
  "resp_equipment",
] as const;

export type Role = (typeof ROLES)[number];

/**
 * Anciens rôles → rôle de reprise, pour migrer les comptes, les postes posés
 * sur la carte et les boucles déjà enregistrés (ADR 0040).
 */
export const LEGACY_ROLE_MAP: Record<string, Role> = {
  auditor: "strategic",
  command: "pct_chef",
  dispatcher: "pct_operations",
  unit_commander: "resp_unit",
  field_agent: "resp_unit",
  opcom: "pco_operations",
  tacom: "pct_chef",
  bluecell: "pct_operations",
  greencell: "pct_logistique",
  orangecell: "pct_securite",
};

/** Libellés français des rôles. */
export const ROLE_LABELS: Record<Role, string> = {
  superadmin: "Super Administrateur",
  admin: "Administrateur",
  strategic: "État-major général et COIA",
  place_arme: "Place d'Armes",
  wali: "Wali / Gouverneur",
  pco_secretariat: "PC opérationnel · Secrétariat et synthèse",
  pco_operations: "PC opérationnel · Cellule opérations",
  pco_logistique: "PC opérationnel · Cellule logistique",
  pco_technique: "PC opérationnel · Cellule technique",
  pco_communication: "PC opérationnel · Cellule communication et information",
  pct_chef: "PC tactique · Chef PC",
  pct_securite: "PC tactique · Équipe sécurité",
  pct_operations: "PC tactique · Équipe opérations",
  pct_logistique: "PC tactique · Équipe logistique",
  far_chef: "PC FAR · Chef PC",
  far_planification: "PC FAR · Cellule planification et renseignement",
  far_operations: "PC FAR · Cellule opérations et synthèse",
  far_logistique: "PC FAR · Cellule logistique",
  resp_hospital: "Responsable Hôpital",
  resp_field_hospital: "Responsable Hôpital de campagne",
  resp_shelter: "Responsable Abri",
  resp_morgue: "Responsable Morgue",
  resp_mobile_morgue: "Responsable Morgue mobile",
  resp_unit: "Responsable Unité",
  resp_equipment: "Responsable Équipement",
};

// ---------------------------------------------------------------------------
// Matrice des droits
// ---------------------------------------------------------------------------

/** Codes d'une case : V=visualiser, A=ajouter, M=modifier, R=archiver (Ar). */
type Cell = string;
type Row = Partial<Record<Role, Cell>>;

const V = "V", AV = "AV", VM = "VM", AMV = "AMV", ALL = "AMRV";

/** Les autorités : l'état-major général et la Place d'Armes observent, le Wali dirige (ses cases propres l'emportent). */
const AUTORITES = ["strategic", "place_arme", "wali"] as const satisfies readonly Role[];
const PCO = ["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"] as const satisfies readonly Role[];
const PCT = ["pct_chef", "pct_securite", "pct_operations", "pct_logistique"] as const satisfies readonly Role[];
const FAR = ["far_chef", "far_planification", "far_operations", "far_logistique"] as const satisfies readonly Role[];
/** Les treize cellules et équipes du dispositif ORSEC. */
const CELLULES = [...PCO, ...PCT, ...FAR] as const;
/** Les trois cellules logistiques : elles portent les mêmes moyens, chacune à son échelon. */
const LOGISTIQUES = ["pco_logistique", "pct_logistique", "far_logistique"] as const satisfies readonly Role[];
const RESPONSABLES = [
  "resp_hospital", "resp_field_hospital", "resp_shelter", "resp_morgue", "resp_mobile_morgue", "resp_unit", "resp_equipment",
] as const satisfies readonly Role[];

/** La même case pour plusieurs rôles. Une case écrite plus bas dans la ligne l'emporte. */
const a = (cell: Cell, ...groupes: (readonly Role[])[]): Row => Object.fromEntries(groupes.flat().map((r) => [r, cell]));

/**
 * Une ligne par fonctionnalité (ADR 0040). Un rôle absent d'une ligne n'y a
 * AUCUN droit. Le Super Administrateur n'y figure pas : il détient tout (`*`).
 * La matrice dit CE QU'un rôle peut faire ; SUR QUOI est l'affaire de la
 * portée : région pour le Wali, le PC opérationnel et le PC FAR, opération pour
 * le PC tactique, entité pour un responsable.
 *
 * Le Wali dirige le PC opérationnel lui-même, sans intermédiaire (réponse du
 * commandement, 31 décembre 2026) : il modifie et clôt un incident, met un plan
 * en vigueur, ordonne et valide les rapports de sa région.
 */
const MATRIX: Record<(typeof MATRIX_FEATURES)[number], Row> = {
  dashboard: { admin: ALL, strategic: V },
  dash_incident: { admin: ALL, ...a(V, AUTORITES, CELLULES, RESPONSABLES) },
  dash_hospital: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_hospital", "resp_field_hospital"]) },
  dash_shelter: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_shelter"]) },
  dash_morgue: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_hospital", "resp_field_hospital", "resp_morgue", "resp_mobile_morgue"]) },
  dash_unit: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_unit", "resp_equipment"]) },
  map: { admin: ALL, ...a(V, AUTORITES, CELLULES, RESPONSABLES) },
  // Déclarer : la Cellule opérations du PC opérationnel, le chef du PC tactique
  // et celui du PC FAR (réponse du commandement). Le Secrétariat modifie et archive, il ne déclare pas. LESQUELS
  // chacun voit est l'affaire du `VisibilityService`.
  incidents: {
    admin: ALL, ...a(V, AUTORITES, CELLULES, RESPONSABLES),
    pco_operations: ALL, pco_secretariat: "VMR", wali: "VMR", pct_chef: AMV, far_chef: ALL,
  },
  subincidents: {
    admin: ALL, ...a(V, AUTORITES, CELLULES),
    pco_operations: ALL, pct_chef: ALL, pct_operations: AMV, far_operations: AMV,
  },
  // Le bilan s'affine par ceux qui sont sur place ; les autres le lisent.
  victims: {
    admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_morgue", "resp_mobile_morgue"]),
    pco_operations: ALL, pct_chef: ALL, pct_operations: AMV, pct_logistique: AMV, far_operations: AMV,
    resp_unit: AMV, resp_hospital: AMV, resp_field_hospital: AMV,
  },
  // Le Soutien médical vit dans les trois cellules logistiques : elles tiennent
  // le réseau et déploient les hôpitaux de campagne.
  hospinet: {
    admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, LOGISTIQUES),
    resp_hospital: AMV, resp_field_hospital: VM,
  },
  // Les Actions sociales (équipe opérations du PC tactique) accueillent les
  // sinistrés ; les cellules logistiques installent et ravitaillent.
  shelters: {
    admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, LOGISTIQUES),
    pct_operations: AMV, resp_shelter: AMV,
  },
  morgue: {
    admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, LOGISTIQUES),
    resp_morgue: AMV, resp_mobile_morgue: AMV, resp_hospital: V, resp_field_hospital: V,
  },
  units: { admin: ALL, ...a(V, AUTORITES, CELLULES), resp_unit: AMV },
  equipment: {
    admin: ALL, ...a(V, ["place_arme", "wali"], CELLULES), ...a(AMV, LOGISTIQUES),
    resp_unit: V, resp_equipment: AMV,
  },
  teams: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_unit", "resp_equipment"]) },
  comms: { admin: ALL, ...a(VM, AUTORITES, CELLULES, RESPONSABLES) },
  reports: {
    admin: ALL, ...a(V, AUTORITES, CELLULES),
    wali: AMV, pco_secretariat: ALL, pco_operations: ALL, pct_chef: AMV, far_chef: AMV, far_operations: AMV,
  },
  analytics: { admin: ALL, ...a(V, AUTORITES, CELLULES, ["resp_unit"]) },
  assistant: { admin: ALL, ...a(VM, AUTORITES, CELLULES, RESPONSABLES) },
  users: { admin: ALL },
  settings: { admin: ALL },
};

/** Les modules que l'ancien tableur ne portait pas. Mêmes règles, même notation. */
const LEGACY: Record<(typeof LEGACY_FEATURES)[number], Row> = {
  // Engager des personnes, des véhicules ou du matériel sur un incident (ADR
  // 0032) : les cellules qui conduisent et celles qui soutiennent.
  dispatch: {
    admin: V, wali: V, pco_secretariat: V, pct_securite: V,
    ...a(AMV, ["pco_operations", "pct_chef", "pct_operations", "far_chef", "far_operations"], LOGISTIQUES),
  },
  // Le tri est tenu par le médical : au PC tactique, au PC FAR et à l'entrée
  // d'un hôpital de campagne.
  triage: {
    admin: V, ...a(V, ["pco_operations", "pct_chef", "far_chef", "resp_hospital", "resp_morgue", "resp_mobile_morgue"], LOGISTIQUES),
    ...a(AMV, ["pct_operations", "far_operations", "resp_field_hospital"]),
  },
  ics: {
    admin: V, wali: V, ...a(V, ["pco_operations", "pct_securite", "pct_logistique", "far_chef", "far_operations"]),
    ...a(AMV, ["pco_secretariat", "pct_chef", "pct_operations", "far_planification"]),
  },
  // Relevé des dommages : les agents sur le terrain évaluent les bâtiments
  // (décision du 15 décembre 2026, ADR 0019), la Cellule technique expertise.
  // Retirer une fiche reste au seul Super Administrateur.
  damage: {
    admin: V, wali: V, ...a(V, ["pco_secretariat", "pco_operations", "pct_chef", "pct_securite", "far_chef", "far_planification"], LOGISTIQUES),
    ...a(AMV, ["resp_unit", "pco_technique", "pct_operations", "far_operations"]),
  },
  // `M` déclenche et lève le plan : le Wali et le Secrétariat Général en son
  // nom, l'état-major général et le chef du PC FAR (réponse du commandement). `A` consigne une décision dans la main courante.
  orsec: {
    admin: V, strategic: VM, place_arme: V, ...a(V, CELLULES), ...a(AV, PCO), pct_chef: AV, far_chef: AMV,
    wali: AMV, pco_secretariat: AMV,
  },
  // La Cellule technique rédige ; mettre en vigueur et déclencher demandent en
  // plus `orsec:update`.
  plans: {
    admin: V, ...a(V, AUTORITES, CELLULES),
    ...a(AMV, ["pco_technique", "pco_secretariat", "far_planification"]), wali: VM,
  },
  // Tenir les listes revient aux cellules logistiques, à l'Administration et
  // au chef d'unité pour SON unité (ADR 0034) ; ceux qui engagent les lisent.
  personnel: {
    admin: ALL, wali: V, ...a(V, ["pco_secretariat", "pco_operations", "pct_chef", "pct_operations", "far_chef", "far_operations"]),
    ...a(AMV, LOGISTIQUES), resp_unit: AMV,
  },
  workorders: { admin: V, ...a(AMV, LOGISTIQUES), resp_equipment: AMV },
  seismic: { admin: V, ...a(V, AUTORITES, CELLULES) },
  audit: { admin: V, strategic: V },
  // Moyens aériens : la conduite, et la Cellule technique pour les feux de forêts.
  aviation: { admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, ["pco_operations", "pco_technique", "pct_chef"]) },
  // Traceurs GPS : DÉCLARER un boîtier est l'acte qui l'AUTORISE à parler à la
  // station (le registre est la liste blanche de l'écouteur TCP). Il revient à
  // la conduite et au soutien logistique régional. La suppression définitive
  // n'est accordée à personne : l'archivage garde la trace passée du moyen.
  tracking: { admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, ["pco_operations", "pco_logistique", "pct_chef"]) },
  // Administration des canaux — ligne SÉPARÉE de `comms`, et c'est le point :
  // tous lisent et écrivent, mais créer, renommer ou supprimer un canal touche
  // à la structure du centre. Le Secrétariat Général ouvre et renomme ; seul
  // l'Administrateur archive.
  comms_admin: { admin: ALL, pco_secretariat: "AM" },
  // Édition de la carte (lot #12) : ligne VIDE à dessein — personne, hormis le
  // joker du Super Administrateur. L'Administrateur ne l'hérite pas.
  map_edit: {},
  // NRBC : déclarer la substance et choisir le référentiel du panache revient à
  // la conduite et à la Cellule technique (risques technologiques).
  nrbc: { admin: ALL, ...a(V, AUTORITES, CELLULES), ...a(AMV, ["pco_operations", "pco_technique", "pct_chef"]) },
  // Boucles : la conduite et le soutien ordonnent, les responsables demandent,
  // acceptent et jalonnent. Qui peut agir sur QUELLE boucle reste tranché par
  // le domaine, pas par cette table.
  missions: {
    admin: ALL, ...a(V, AUTORITES, CELLULES),
    ...a(AMV, ["wali", "pco_operations"], PCT, ["far_chef", "far_operations"], LOGISTIQUES, RESPONSABLES),
  },
};

/** Développe un code de cellule en liste d'actions. */
function expand(cell: Cell): Action[] {
  const out: Action[] = [];
  if (cell.includes("V")) out.push("view");
  if (cell.includes("A")) out.push("create");
  if (cell.includes("M")) out.push("update");
  if (cell.includes("R")) out.push("archive");
  // `delete` n'est JAMAIS accordé par la matrice — réservé au superadmin.
  return out;
}

/** Construit la dotation effective de chaque rôle à partir des deux tables. */
function buildRolePermissions(): Record<Role, Permission[] | "*"> {
  const out = {} as Record<Role, Permission[] | "*">;
  for (const role of ROLES) out[role] = role === "superadmin" ? "*" : [];
  const apply = (table: Record<string, Partial<Record<Role, Cell>>>) => {
    for (const [feature, byRole] of Object.entries(table)) {
      for (const [role, cell] of Object.entries(byRole) as [Role, Cell][]) {
        const grant = out[role];
        if (grant === "*") continue;
        for (const action of expand(cell)) grant.push(`${feature as Feature}:${action}`);
      }
    }
  };
  apply(MATRIX);
  apply(LEGACY);
  return out;
}

/**
 * Attribution des permissions par rôle. `"*"` = toutes les permissions (le
 * Super Administrateur, seul habilité à supprimer).
 * Tout ce qui n'est pas explicitement accordé est refusé (default-deny).
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[] | "*"> = buildRolePermissions();

/** Résout la liste effective des permissions d'un rôle. */
export function permissionsForRole(role: Role): Permission[] {
  const grant = ROLE_PERMISSIONS[role];
  return grant === "*" ? [...PERMISSIONS] : grant;
}

/** Contrôle RBAC : le rôle possède-t-il la permission demandée ? */
export function roleHasPermission(role: Role, perm: Permission): boolean {
  const grant = ROLE_PERMISSIONS[role];
  return grant === "*" || grant.includes(perm);
}

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------------------
// Règles d'attribution de rôles à la création/modification d'un utilisateur.
// Appliquées côté serveur (frontière de sécurité) ; le frontend les reflète.
// ---------------------------------------------------------------------------

/**
 * Rôles qu'un créateur a le droit d'attribuer :
 * - le Super Administrateur peut attribuer tous les rôles ;
 * - l'Administrateur peut attribuer tous les rôles SAUF superadmin et admin ;
 * - tout autre rôle ne peut attribuer aucun rôle.
 */
export function assignableRoles(creator: Role): Role[] {
  if (creator === "superadmin") return [...ROLES];
  if (creator === "admin") return ROLES.filter((r) => r !== "superadmin" && r !== "admin");
  return [];
}

/** Un Super Administrateur peut attribuer plusieurs rôles ; un Admin un seul. */
export function canAssignMultipleRoles(creator: Role): boolean {
  return creator === "superadmin";
}

// ---------------------------------------------------------------------------
// Matrice rôle → fonctionnalités (modules visibles dans la navigation).
// Dérivée du droit de VISUALISER : un rôle voit un module s'il peut le lire.
// Reste pilotable par le Super Administrateur depuis l'écran Utilisateurs.
// ---------------------------------------------------------------------------

export const MODULE_FEATURES = FEATURES;
export type ModuleFeature = Feature;

/** Fonctionnalités visibles par défaut pour chaque rôle (droit `view`). */
export const DEFAULT_ROLE_FEATURES: Record<Role, Record<string, boolean>> = Object.fromEntries(
  ROLES.map((role) => [
    role,
    Object.fromEntries(FEATURES.map((f) => [f, roleHasPermission(role, `${f}:view`)])),
  ]),
) as Record<Role, Record<string, boolean>>;

/**
 * Modules ouverts à un rôle APRÈS la mise en service d'une station. Une
 * station garde sa matrice rôle → fonctionnalités telle qu'elle était
 * enregistrée : sans cette liste, le rôle aurait le droit (la matrice des
 * permissions) mais ne verrait jamais le module dans son menu. Chaque entrée
 * ouvre la case UNE fois, puis est notée comme appliquée ; le Super
 * Administrateur reste libre de la refermer ensuite. Ajouter une entrée quand
 * un rôle gagne `<module>:view` ; ne jamais en retirer.
 */
export const FEATURE_GRANTS: readonly { id: string; role: Role; feature: string }[] = [
  // Relevé des dommages par les agents sur le terrain (ADR 0019).
  { id: "2026-12-15-resp_unit-damage", role: "resp_unit", feature: "damage" },
  // Organisation ORSEC (ADR 0040) : chaque responsable voit la carte, les
  // incidents qui le concernent et la messagerie ; les autorités suivent tout
  // ce que leur territoire engage.
  { id: "2026-12-31-strategic-subincidents", role: "strategic", feature: "subincidents" },
  { id: "2026-12-31-place_arme-subincidents", role: "place_arme", feature: "subincidents" },
  { id: "2026-12-31-place_arme-shelters", role: "place_arme", feature: "shelters" },
  { id: "2026-12-31-place_arme-orsec", role: "place_arme", feature: "orsec" },
  { id: "2026-12-31-place_arme-plans", role: "place_arme", feature: "plans" },
  { id: "2026-12-31-wali-subincidents", role: "wali", feature: "subincidents" },
  { id: "2026-12-31-wali-shelters", role: "wali", feature: "shelters" },
  { id: "2026-12-31-wali-equipment", role: "wali", feature: "equipment" },
  { id: "2026-12-31-wali-damage", role: "wali", feature: "damage" },
  { id: "2026-12-31-wali-orsec", role: "wali", feature: "orsec" },
  { id: "2026-12-31-wali-plans", role: "wali", feature: "plans" },
  { id: "2026-12-31-wali-dispatch", role: "wali", feature: "dispatch" },
  { id: "2026-12-31-wali-ics", role: "wali", feature: "ics" },
  { id: "2026-12-31-wali-personnel", role: "wali", feature: "personnel" },
  { id: "2026-12-31-resp_hospital-triage", role: "resp_hospital", feature: "triage" },
  { id: "2026-12-31-resp_shelter-incidents", role: "resp_shelter", feature: "incidents" },
  { id: "2026-12-31-resp_morgue-map", role: "resp_morgue", feature: "map" },
  { id: "2026-12-31-resp_morgue-incidents", role: "resp_morgue", feature: "incidents" },
  { id: "2026-12-31-resp_unit-incidents", role: "resp_unit", feature: "incidents" },
  { id: "2026-12-31-resp_equipment-dash_incident", role: "resp_equipment", feature: "dash_incident" },
  { id: "2026-12-31-resp_equipment-dash_unit", role: "resp_equipment", feature: "dash_unit" },
  { id: "2026-12-31-resp_equipment-map", role: "resp_equipment", feature: "map" },
  { id: "2026-12-31-resp_equipment-incidents", role: "resp_equipment", feature: "incidents" },
  { id: "2026-12-31-resp_equipment-teams", role: "resp_equipment", feature: "teams" },
  { id: "2026-12-31-resp_equipment-comms", role: "resp_equipment", feature: "comms" },
  { id: "2026-12-31-resp_equipment-assistant", role: "resp_equipment", feature: "assistant" },
];

/** Copie profonde des défauts (état initial modifiable). */
export function defaultRoleFeatures(): Record<Role, Record<string, boolean>> {
  return structuredClone(DEFAULT_ROLE_FEATURES);
}
