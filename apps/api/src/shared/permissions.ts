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
  "analytics",      // Retour d'expérience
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
  "dispatch",   // Répartiteur : besoins et mouvements
  "assignments", // Engagement de personnes, de véhicules et de matériel sur un incident (chaque côté les siens)
  "unit_assignments", // Affectation d'une unité à un incident (chaque côté les siennes)
  "field_deployment", // Déployer un hôpital de campagne
  "morgue_deployment", // Déployer une morgue mobile
  "identities", // Lire les noms des blessés et des morts
  "relatives",  // Recherche d'un proche
  "releases",   // Communiqués de presse
  "exercises",  // Mode exercice : un monde à part, où rien ne touche au réel
  "scenarios",  // Registre des scénarios : ce que la station a joué, et ce qu'elle en retient (ADR 0100)
  "tracings",   // Périmètres, barrages et itinéraires tracés sur la carte
  "sketches",   // Croquis dessinés sur la carte
  "logbook",    // Main courante d'une opération
  "triage",     // Triage de masse
  "ics",        // Formulaires ICS
  "damage",     // Évaluation des dommages
  "orsec",      // Tableau ORSEC
  "orsec_roster", // Organigramme et permanence du plan ORSEC
  "plans",      // Plans
  "personnel",  // Roster du personnel
  "workorders", // Bons de travail
  "seismic",    // Sismologie / météo
  "audit",      // Journal d'audit
  "aviation",   // Suivi aérien (feux de forêt) — absent de la matrice, à arbitrer
  "nrbc",       // Capacité NRBC (panache chimique) — absent de la matrice, à arbitrer
  "signals",    // Signalements à confirmer (qui signale, qui confirme)
  "command",    // Dispositif militaire d'un incident : activer un PC FAR, installer un PC tactique
  "closure",    // Clôture d'un incident : la proposer, la valider
  "alert_level", // Niveau d'alerte national
  "flash",      // Message Flash, à accuser
  "missions",   // Ordres, tâches et demandes en cours — à arbitrer
  "tracking",   // Moyens suivis au sol : traceurs FMC920 et téléphones (ADR 0008, 0067)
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
  analytics: "Retour d'expérience",
  assistant: "Assistant IA",
  users: "Gestion des utilisateurs",
  settings: "Paramètres",
  dispatch: "Répartiteur",
  assignments: "Engagement de personnel, de véhicules et de matériel",
  unit_assignments: "Affectation des unités aux incidents",
  field_deployment: "Déploiement d'un hôpital de campagne",
  morgue_deployment: "Déploiement d'une morgue mobile",
  identities: "Noms des blessés et des morts",
  relatives: "Recherche d'un proche",
  releases: "Communiqués de presse",
  exercises: "Exercices",
  scenarios: "Scénarios",
  tracings: "Périmètres, barrages et itinéraires",
  sketches: "Croquis sur la carte",
  logbook: "Main courante des opérations",
  triage: "Triage de masse",
  ics: "Formulaires ICS",
  damage: "Évaluation des dommages",
  orsec: "Tableau ORSEC",
  orsec_roster: "Organigramme et permanence ORSEC",
  plans: "Plans",
  personnel: "Personnel",
  workorders: "Bons de travail",
  seismic: "Sismologie & météo",
  audit: "Journal d'audit",
  aviation: "Suivi aérien",
  nrbc: "NRBC",
  signals: "Signalements",
  command: "Dispositif militaire (PC FAR, PC tactique)",
  closure: "Clôture des incidents",
  alert_level: "Niveau d'alerte national",
  flash: "Message Flash, à accuser",
  missions: "Missions (ordres, tâches et demandes)",
  tracking: "Traceurs GPS (FMC920)",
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
  // Commandement militaire.
  "coia",
  "strategic",
  "place_arme",
  // PC FAR : activé par le COIA pour un incident ou une mission.
  "far_chef",
  "far_planification",
  "far_operations",
  "far_logistique",
  // PC tactique : met les unités en œuvre sur le terrain.
  "pct_chef",
  "pct_securite",
  "pct_operations",
  "pct_logistique",
  // Collaborateurs civils : le Ministère de l'Intérieur, le Wali, et le PC
  // opérationnel de la région, que le Wali dirige.
  "interieur",
  "wali",
  "pco_secretariat",
  "pco_operations",
  "pco_logistique",
  "pco_technique",
  "pco_communication",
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
  opcom: "far_chef",
  tacom: "pct_chef",
  bluecell: "pct_operations",
  greencell: "pct_logistique",
  orangecell: "pct_securite",
};

/** Libellés français des rôles. */
export const ROLE_LABELS: Record<Role, string> = {
  superadmin: "Super Administrateur",
  admin: "Administrateur",
  coia: "COIA · Centre opérationnel interarmées",
  strategic: "État-major général",
  place_arme: "Place d'Armes",
  far_chef: "PC FAR · Chef PC",
  far_planification: "PC FAR · Cellule planification et renseignement",
  far_operations: "PC FAR · Cellule opérations et synthèse",
  far_logistique: "PC FAR · Cellule logistique",
  pct_chef: "PC tactique · Chef PC",
  pct_securite: "PC tactique · Équipe sécurité",
  pct_operations: "PC tactique · Équipe opérations",
  pct_logistique: "PC tactique · Équipe logistique",
  interieur: "Ministère de l'Intérieur",
  wali: "Wali",
  pco_secretariat: "PC opérationnel · Secrétariat et synthèse",
  pco_operations: "PC opérationnel · Cellule opérations",
  pco_logistique: "PC opérationnel · Cellule logistique",
  pco_technique: "PC opérationnel · Cellule technique",
  pco_communication: "PC opérationnel · Cellule communication et information",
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

const PCO = ["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"] as const satisfies readonly Role[];
const PCT = ["pct_chef", "pct_securite", "pct_operations", "pct_logistique"] as const satisfies readonly Role[];
const FAR = ["far_chef", "far_planification", "far_operations", "far_logistique"] as const satisfies readonly Role[];
/** Le commandement militaire au-dessus du PC FAR : le COIA active et conduit, les deux autres suivent. */
const HAUT = ["coia", "strategic", "place_arme"] as const satisfies readonly Role[];
/** La chaîne militaire, du COIA aux équipes du PC tactique. */
const MILITAIRES = [...HAUT, ...FAR, ...PCT] as const;
/** Les collaborateurs civils : le Ministère de l'Intérieur, le Wali et le PC opérationnel qu'il dirige. */
const CIVILS = ["interieur", "wali", ...PCO] as const satisfies readonly Role[];
/** Le soutien militaire : la cellule logistique du PC FAR et l'équipe logistique du PC tactique. */
const SOUTIEN = ["far_logistique", "pct_logistique"] as const satisfies readonly Role[];
const RESPONSABLES = [
  "resp_hospital", "resp_field_hospital", "resp_shelter", "resp_morgue", "resp_mobile_morgue", "resp_unit", "resp_equipment",
] as const satisfies readonly Role[];

/** La même case pour plusieurs rôles. Une case écrite plus bas dans la ligne l'emporte. */
const a = (cell: Cell, ...groupes: (readonly Role[])[]): Row => Object.fromEntries(groupes.flat().map((r) => [r, cell]));

/**
 * Une ligne par fonctionnalité (ADR 0040). Un rôle absent d'une ligne n'y a
 * AUCUN droit. Le Super Administrateur n'y figure pas : il détient tout (`*`).
 * La matrice dit CE QU'un rôle peut faire ; SUR QUOI est l'affaire de la
 * portée : le pays pour le COIA et le Ministère de l'Intérieur, la région pour
 * la Place d'Armes, le Wali et le PC opérationnel, l'opération pour le PC FAR
 * et le PC tactique, l'entité pour un responsable.
 *
 * IRIS est une plateforme MILITAIRE (doctrine du commandement, 31 décembre
 * 2026) : le COIA active un PC FAR et affecte les unités, le PC FAR conduit, le
 * PC tactique met les unités en œuvre sur le terrain. Les civils COLLABORENT :
 * ils déclarent, tiennent la fiche de l'incident avec les militaires, engagent
 * LEURS unités (Protection civile, Sûreté nationale, Forces auxiliaires) et
 * demandent aux militaires celles qu'ils n'ont pas.
 *
 * Une case ne dit pas QUELS moyens : un compte civil ne lit, sur toutes ces
 * lignes, que les moyens civils et les militaires que le PC FAR partage avec
 * lui (`MeansViewService`), et chacun n'engage que ceux de son côté
 * (`shared/sides.ts`, ADR 0041).
 */
const MATRIX: Record<(typeof MATRIX_FEATURES)[number], Row> = {
  // La synthèse nationale compte les moyens militaires : aucun civil ne l'ouvre.
  dashboard: a(V, ["admin", "coia", "strategic"]),
  dash_incident: a(V, ["admin"], MILITAIRES, CIVILS, RESPONSABLES),
  dash_hospital: a(V, ["admin"], MILITAIRES, CIVILS, ["resp_hospital", "resp_field_hospital"]),
  dash_shelter: a(V, ["admin"], MILITAIRES, CIVILS, ["resp_shelter"]),
  dash_morgue: a(V, ["admin"], MILITAIRES, CIVILS, ["resp_hospital", "resp_field_hospital", "resp_morgue", "resp_mobile_morgue"]),
  dash_unit: a(V, ["admin"], MILITAIRES, CIVILS, ["resp_unit", "resp_equipment"]),
  // Le Responsable Équipement tient un parc : il a la messagerie, pas la carte (réponse 85).
  map: { ...a(V, ["admin"], MILITAIRES, CIVILS, RESPONSABLES), resp_equipment: "" },
  // Déclarer : le COIA, l'état-major général, le chef du PC FAR et sa Cellule
  // opérations, le Ministère de l'Intérieur (réponses du commandement). Les
  // autres SIGNALENT (`signals`). Le PC opérationnel et le PC tactique tiennent
  // la fiche ; archiver revient à ceux qui valident la clôture. LESQUELS
  // chacun voit est l'affaire du `VisibilityService`.
  incidents: {
    admin: ALL, ...a(V, MILITAIRES, CIVILS, RESPONSABLES),
    ...a(ALL, ["coia", "strategic", "interieur"]), ...a(AMV, ["far_chef", "far_operations"]),
    ...a(VM, ["pct_chef", "wali", "pco_operations", "pco_secretariat"]),
  },
  // « Cellule opérations du PC opérationnel peut ajouter et déclarer des sous
  // incidents » : elle ne déclare pas l'incident, elle en détaille les suites.
  subincidents: {
    admin: ALL, ...a(V, MILITAIRES, CIVILS),
    coia: ALL, far_chef: ALL, pct_chef: ALL, ...a(AMV, ["far_operations", "pct_operations", "wali", "pco_secretariat", "pco_operations"]),
  },
  // Le bilan s'affine par ceux qui sont sur place ; le PC opérationnel y tient
  // celui de la population.
  victims: {
    admin: AMV, ...a(V, MILITAIRES, CIVILS, ["resp_morgue", "resp_mobile_morgue"]),
    ...a(AMV, ["pct_chef", "pct_operations", "pct_logistique", "far_operations", "wali", "pco_secretariat", "pco_operations", "resp_unit", "resp_hospital", "resp_field_hospital"]),
  },
  // Le Soutien médical militaire tient le réseau et déploie les hôpitaux de campagne.
  // Celui du PC opérationnel tient le réseau civil ; chacun son côté (`assertMaintains`).
  hospinet: {
    admin: ALL, ...a(V, MILITAIRES, CIVILS), ...a(AMV, ["far_chef"], SOUTIEN), pco_logistique: VM,
    resp_hospital: AMV, resp_field_hospital: VM,
  },
  // Les Actions sociales (équipe opérations du PC tactique) accueillent les
  // sinistrés ; la population se loge avec le concours du PC opérationnel.
  shelters: {
    admin: ALL, ...a(V, MILITAIRES, CIVILS), ...a(AMV, SOUTIEN, ["pct_operations", "pco_logistique"]),
    resp_shelter: AMV,
  },
  morgue: {
    admin: ALL, ...a(V, MILITAIRES, CIVILS), ...a(AMV, ["far_chef"], SOUTIEN), pco_logistique: VM,
    resp_morgue: AMV, resp_mobile_morgue: AMV, resp_hospital: V, resp_field_hospital: V,
  },
  // Créer une unité, c'est l'inscrire à l'annuaire : `teams:create`.
  units: { admin: "VMR", ...a(V, MILITAIRES, CIVILS), resp_unit: VM },
  equipment: {
    admin: ALL, ...a(V, ["coia", "place_arme"], FAR, PCT, ["wali", "pco_operations"]), ...a(AMV, SOUTIEN, ["pco_logistique"]),
    resp_unit: V, resp_equipment: AMV,
  },
  teams: { admin: AV, ...a(V, MILITAIRES, CIVILS, ["resp_unit", "resp_equipment"]) },
  // Lire et écrire vont ensemble ; OÙ l'on entre se déduit de la fonction (`modules/comms`, ADR 0052).
  comms: a(V, ["admin"], MILITAIRES, CIVILS, RESPONSABLES),
  // Écrire le point d'une opération revient au PC qui la conduit ; publié, il ne
  // se corrige ni ne s'archive (ADR 0047, 0064).
  reports: { admin: AV, ...a(V, MILITAIRES, CIVILS), ...a(AV, ["far_chef", "far_operations", "pco_secretariat", "pco_operations"]) },
  analytics: a(V, ["admin"], MILITAIRES, CIVILS, ["resp_unit"]),
  assistant: a(VM, ["admin"], MILITAIRES, CIVILS, RESPONSABLES),
  // Un compte se désactive (`M`) ; l'effacer revient au seul Super Administrateur.
  users: { admin: AMV },
  settings: { admin: VM },
};

/** Les modules que l'ancien tableur ne portait pas. Mêmes règles, même notation. */
const LEGACY: Record<(typeof LEGACY_FEATURES)[number], Row> = {
  // La file des demandes et les mouvements. `A` inscrit une demande : le PC
  // tactique demande des moyens au PC FAR ou au PC opérationnel, celui-ci en
  // demande aux militaires. `M` conduit un mouvement et refuse une demande.
  // SERVIR une demande, c'est affecter : voir la ligne suivante.
  dispatch: {
    admin: V, strategic: V, place_arme: V, pco_secretariat: V, pct_securite: V,
    ...a(AMV, ["wali", "pco_operations", "pco_logistique"]),
    ...a(AMV, ["coia", "far_chef", "far_operations", "far_logistique", "pct_chef", "pct_operations", "pct_logistique"]),
  },
  // AFFECTER une unité à un incident (`A`), l'en retirer (`M`) : le COIA,
  // l'état-major général, la Place d'Armes pour les unités de sa région, le chef
  // du PC FAR et sa Cellule opérations ; pour les unités civiles, la Cellule
  // opérations du PC opérationnel (réponse 49 du commandement, ADR 0044). Le PC
  // tactique met ensuite en œuvre ce qu'on lui a affecté (`missions:create`).
  unit_assignments: {
    admin: V, ...a(V, MILITAIRES, CIVILS),
    ...a(AMV, ["coia", "strategic", "place_arme", "far_chef", "far_operations", "pco_operations"]),
  },
  // Engager une personne, un véhicule ou du matériel : ceux qui affectent les
  // unités, et la cellule logistique de chaque PC, qui tient les parcs.
  assignments: {
    admin: V, ...a(V, PCT, ["wali", "pco_secretariat"]),
    ...a(AMV, ["coia", "strategic", "place_arme", "far_chef", "far_operations", "far_logistique", "pco_operations", "pco_logistique"]),
  },
  // Déployer un hôpital de campagne (réponse 52) ou une morgue mobile (réponse
  // 53). Un directeur d'hôpital, civil ou militaire, déploie ceux du sien.
  field_deployment: { admin: AV, ...a(AV, ["coia", "far_chef", "far_logistique", "pco_logistique", "resp_hospital"]) },
  morgue_deployment: { admin: AV, ...a(AV, ["far_chef", "far_logistique", "pco_logistique", "resp_hospital"]) },
  // Les noms des blessés et des morts (réponse 54). Les autres lisent les
  // chiffres et les fiches sans nom. Un responsable d'hôpital ou de morgue lit
  // ceux de SON site, et chacun ceux qu'il a saisis (`names.ts`).
  identities: {
    admin: V,
    ...a(V, HAUT, ["far_chef", "far_operations", "pct_chef", "pct_operations", "interieur", "wali", "pco_secretariat", "pco_operations"]),
  },
  // Une famille cherche quelqu'un : l'équipe chargée des Actions sociales inscrit
  // sa demande, cherche et la rappelle (réponse 74, ADR 0051).
  relatives: { admin: V, pct_chef: V, pct_operations: AMV },
  // « La Cellule communication rédige, le PC FAR vérifie ce qui touche aux
  // militaires, le Wali approuve » (réponse 80, ADR 0055). `A` écrit et diffuse,
  // `M` relit et renvoie ; le COIA relit tant qu'aucun PC FAR n'est en place.
  releases: {
    admin: V, ...a(V, HAUT, ["pct_chef", "interieur", "pco_secretariat", "pco_operations"]),
    ...a(VM, ["coia", "far_chef", "far_planification", "far_operations", "wali"]), pco_communication: AV,
  },
  // S'exercer (réponse 83, ADR 0060). Tous y entrent, avec leur rôle ; le COIA,
  // l'état-major général et l'Administrateur ouvrent et ferment.
  exercises: { ...a(V, MILITAIRES, CIVILS, RESPONSABLES), ...a(AMV, ["admin", "coia", "strategic"]) },
  // Jouer un scénario, c'est préparer une décision (ADR 0100) : lisent ceux qui
  // commandent et leurs collaborateurs civils — un responsable d'entité tient la
  // sienne, il ne joue pas d'hypothèse ; écrivent ceux qui rédigent les plans
  // (Cellule planification et Cellule opérations du PC FAR, Secrétariat Général,
  // Cellule technique du PC opérationnel), avec le commandement. Archiver est
  // `M` ; retirer reste au seul Super Administrateur.
  scenarios: {
    admin: AMV, ...a(V, MILITAIRES, CIVILS),
    ...a(AMV, ["coia", "strategic", "far_chef", "far_planification", "far_operations", "pct_chef", "pco_secretariat", "pco_technique"]),
  },
  // Tracer un périmètre, un barrage ou un itinéraire (réponse 51, ADR 0057). Un
  // PC tient les siens ; tous ceux qui suivent l'opération les lisent.
  tracings: {
    admin: V, ...a(V, MILITAIRES, CIVILS, RESPONSABLES), resp_equipment: "",
    ...a(AMV, ["far_chef", "far_planification", "far_operations", "pct_chef", "pct_securite", "pct_operations", "pco_operations"]),
  },
  // Un croquis n'engage personne : qui lit la carte y dessine, et choisit qui le
  // lit (ADR 0088). L'Administration ne conduit pas, elle lit.
  sketches: { admin: V, ...a(AMV, MILITAIRES, CIVILS, RESPONSABLES), resp_equipment: "" },
  // La main courante est tenue par les PC qui conduisent, chaque côté la sienne
  // (ADR 0090) ; ceux qui suivent l'opération la lisent.
  logbook: { ...a(V, ["admin"], MILITAIRES, CIVILS), ...a(AMV, ["coia"], FAR, PCT, ["pco_secretariat", "pco_operations", "pco_logistique"]) },
  // Le tri est tenu par le médical : au PC tactique, au PC FAR et à l'entrée
  // d'un hôpital de campagne. Tant qu'aucun PC FAR ne conduit l'opération, avant
  // lui ou après lui, le PC opérationnel le tient (ADR 0063).
  triage: {
    admin: V, ...a(V, ["coia", "far_chef", "far_logistique", "pct_chef", "pct_logistique", "resp_hospital", "resp_morgue", "resp_mobile_morgue"]),
    ...a(AMV, ["pct_operations", "far_operations", "pco_operations", "resp_field_hospital"]),
  },
  // Un formulaire s'approuve à deux (ADR 0093) : le chef du PC FAR relit et
  // approuve ce que sa planification prépare.
  ics: {
    admin: V, ...a(VM, ["far_chef"]), ...a(V, ["coia", "far_operations", "pct_securite", "pct_logistique", "wali", "pco_secretariat", "pco_operations"]),
    ...a(AMV, ["pct_chef", "pct_operations", "far_planification"]),
  },
  // Relevé des dommages : les agents sur le terrain évaluent les bâtiments
  // (décision du 15 décembre 2026, ADR 0019), la Cellule technique expertise.
  // Retirer une fiche reste au seul Super Administrateur.
  damage: {
    admin: V, ...a(V, ["coia", "pct_chef", "pct_securite", "far_chef", "far_planification", "wali", "pco_secretariat", "pco_operations", "pco_logistique"], SOUTIEN),
    ...a(AMV, ["resp_unit", "pco_technique", "pct_operations", "far_operations"]),
  },
  // `M` déclenche et lève le plan : le COIA, l'état-major général, le Ministère
  // de l'Intérieur, le Wali pour sa région et l'Administrateur (réponse du
  // commandement). `A` consigne une décision dans la main courante.
  orsec: {
    admin: AMV, ...a(V, MILITAIRES, CIVILS), ...a(AV, PCO, ["pct_chef", "far_chef"]),
    ...a(AMV, ["coia", "strategic", "interieur", "wali"]),
  },
  // Tenir l'organigramme et la permanence : ceux qui déclenchent, le chef du PC
  // FAR pour ses officiers, et le Secrétariat Général, qui tient le dossier.
  orsec_roster: {
    admin: VM, ...a(V, MILITAIRES, CIVILS), ...a(VM, ["coia", "strategic", "far_chef", "interieur", "wali", "pco_secretariat"]),
  },
  // Rédiger : la planification et les opérations du PC FAR, le Secrétariat
  // Général et la Cellule technique. `R` met un plan en vigueur et l'en retire
  // (réponse 48). Le DÉCLENCHER demande `orsec:update`.
  plans: {
    admin: V, ...a(V, MILITAIRES, CIVILS),
    ...a(AMV, ["far_planification", "far_operations", "pco_technique"]), pco_secretariat: ALL,
    ...a("VMR", ["coia", "strategic", "place_arme", "far_chef", "pct_chef", "wali"]),
  },
  // Les listes nominatives : ceux qui affectent et ceux qui mettent en œuvre
  // les lisent, le soutien, l'Administration et le chef d'unité (pour SON
  // unité, ADR 0034) les tiennent. Un civil n'y trouve que des civils.
  personnel: {
    admin: ALL, ...a(V, ["coia", "pct_chef", "pct_operations", "far_chef", "far_operations", "wali", "pco_operations"]),
    ...a(AMV, SOUTIEN), resp_unit: AMV,
  },
  // Un bon de travail : la logistique de chaque côté le donne et le contrôle ;
  // l'unité et son parc l'exécutent, ou en demandent un (ADR 0066).
  workorders: {
    admin: V, ...a(V, ["far_chef", "pct_chef"]), ...a(AMV, SOUTIEN, ["pco_logistique", "resp_unit", "resp_equipment"]),
  },
  seismic: { admin: V, ...a(V, MILITAIRES, CIVILS) },
  // Le journal de tout ce qui se fait dans IRIS : l'Administrateur seul (réponse 82).
  audit: { admin: V },
  // Moyens aériens : la conduite militaire (« 3D » au PC FAR), et la Cellule
  // technique pour les feux de forêts.
  aviation: { admin: ALL, ...a(V, MILITAIRES, CIVILS), ...a(AMV, ["coia", "far_operations", "pct_chef", "pco_technique"]) },
  // Traceurs GPS : DÉCLARER un boîtier est l'acte qui l'AUTORISE à parler à la
  // station (le registre est la liste blanche de l'écouteur TCP). Chaque PC
  // équipe les siens : un civil ne lit que les moyens civils, jamais la position
  // d'un moyen militaire, et un responsable ceux de son entité (ADR 0067). La
  // suppression définitive n'est accordée à personne : l'archivage garde la trace.
  tracking: {
    admin: AMV, ...a(V, MILITAIRES, ["interieur", "wali", "pco_secretariat", "resp_unit", "resp_hospital", "resp_field_hospital"]),
    ...a(AMV, ["coia", "far_operations", "far_logistique", "pct_chef", "pco_operations", "pco_logistique"]),
  },
  // Édition de la carte (lot #12) : ligne VIDE à dessein — personne, hormis le
  // joker du Super Administrateur. L'Administrateur ne l'hérite pas.
  map_edit: {},
  // NRBC : `M` identifie la nature du danger et la substance, d'où viennent les
  // distances (ADR 0065) : la conduite, l'équipe sécurité qui est devant, le PC
  // opérationnel et sa Cellule technique (risques technologiques).
  nrbc: {
    admin: VM, ...a(V, MILITAIRES, CIVILS),
    ...a(VM, ["coia", "far_chef", "far_planification", "far_operations", "pct_chef", "pct_securite", "pct_operations", "pco_operations", "pco_technique"]),
  },
  // Signaler un événement (`A`) et le confirmer (`M`) : un signalement confirmé
  // devient un incident, ou se rattache à celui qui est déjà ouvert.
  signals: {
    admin: V, ...a(AV, ["place_arme", "pct_chef", "pct_operations", "wali", "pco_secretariat"], RESPONSABLES),
    ...a(VM, ["coia", "strategic", "far_chef", "interieur"]), ...a(AMV, ["far_operations", "pco_operations"]),
  },
  // `A` active le dispositif militaire : le COIA compose le PC FAR et installe
  // le PC tactique, le Ministère de l'Intérieur le DEMANDE au COIA. `M` le fait
  // vivre : le chef du PC FAR installe un PC tactique par zone et propose la fin.
  command: {
    admin: AMV, ...a(V, MILITAIRES, CIVILS, RESPONSABLES),
    coia: AMV, interieur: AV, far_chef: VM,
  },
  // Clôturer se fait à deux : le PC tactique, le PC FAR, le PC opérationnel ou le
  // Ministère de l'Intérieur propose (`A`), le COIA, l'état-major général ou le
  // Ministère de l'Intérieur valide (`M`), jamais la proposition de la même personne.
  closure: {
    admin: VM, ...a(V, MILITAIRES, CIVILS),
    ...a(AV, ["pct_chef", "pct_operations", "far_chef", "far_operations", "pco_operations"]), ...a(VM, ["coia", "strategic"]), interieur: AMV,
  },
  // Lu par tous : le niveau s'affiche dans la barre haute et cadence les
  // comptes rendus de chaque entité. Le fixer est un acte de commandement.
  alert_level: {
    admin: VM, ...a(V, MILITAIRES, CIVILS, RESPONSABLES), ...a(VM, ["coia", "strategic", "interieur"]),
  },
  // Envoyer un message que chacun doit accuser (réponse 55, ADR 0053). Accuser,
  // et voir qui l'a fait, suit le canal : `comms:view` suffit.
  flash: {
    admin: AV, ...a(AV, HAUT, ["far_chef", "far_operations", "pct_chef", "interieur", "wali", "pco_secretariat"], RESPONSABLES),
  },
  // Boucles : chaque côté donne ses ordres d'affectation aux unités qu'il
  // engage, le PC tactique met en œuvre, les responsables demandent, acceptent
  // et jalonnent (`MissionsController`) ; qui peut agir sur QUELLE boucle reste
  // tranché par le domaine, pas par cette table.
  missions: {
    admin: AMV, ...a(V, MILITAIRES, CIVILS),
    ...a(AMV, ["coia", "strategic", "place_arme", "far_chef", "far_operations", "far_logistique"], PCT, ["wali", "pco_secretariat", "pco_operations", "pco_logistique"], RESPONSABLES),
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
  { id: "2026-12-31-strategic-dispatch", role: "strategic", feature: "dispatch" },
  { id: "2026-12-31-place_arme-dispatch", role: "place_arme", feature: "dispatch" },
  { id: "2026-12-31-place_arme-shelters", role: "place_arme", feature: "shelters" },
  { id: "2026-12-31-place_arme-orsec", role: "place_arme", feature: "orsec" },
  { id: "2026-12-31-place_arme-plans", role: "place_arme", feature: "plans" },
  { id: "2026-12-31-wali-subincidents", role: "wali", feature: "subincidents" },
  { id: "2026-12-31-wali-shelters", role: "wali", feature: "shelters" },
  { id: "2026-12-31-wali-damage", role: "wali", feature: "damage" },
  { id: "2026-12-31-wali-orsec", role: "wali", feature: "orsec" },
  { id: "2026-12-31-wali-plans", role: "wali", feature: "plans" },
  { id: "2026-12-31-wali-dispatch", role: "wali", feature: "dispatch" },
  { id: "2026-12-31-wali-ics", role: "wali", feature: "ics" },
  { id: "2026-12-31-resp_hospital-triage", role: "resp_hospital", feature: "triage" },
  { id: "2026-12-31-resp_shelter-incidents", role: "resp_shelter", feature: "incidents" },
  { id: "2026-12-31-resp_morgue-map", role: "resp_morgue", feature: "map" },
  { id: "2026-12-31-resp_morgue-incidents", role: "resp_morgue", feature: "incidents" },
  { id: "2026-12-31-resp_unit-incidents", role: "resp_unit", feature: "incidents" },
  { id: "2026-12-31-resp_equipment-dash_incident", role: "resp_equipment", feature: "dash_incident" },
  { id: "2026-12-31-resp_equipment-dash_unit", role: "resp_equipment", feature: "dash_unit" },
  { id: "2026-12-31-resp_equipment-incidents", role: "resp_equipment", feature: "incidents" },
  { id: "2026-12-31-resp_equipment-teams", role: "resp_equipment", feature: "teams" },
  { id: "2026-12-31-resp_equipment-comms", role: "resp_equipment", feature: "comms" },
  { id: "2026-12-31-resp_equipment-assistant", role: "resp_equipment", feature: "assistant" },
  // Chaque côté engage les siens (ADR 0041) : les civils lisent les unités
  // civiles, ceux qui les engagent aussi leurs listes et leurs parcs.
  { id: "2026-12-31-interieur-teams", role: "interieur", feature: "teams" },
  { id: "2026-12-31-interieur-dash_unit", role: "interieur", feature: "dash_unit" },
  { id: "2026-12-31-wali-teams", role: "wali", feature: "teams" },
  { id: "2026-12-31-wali-dash_unit", role: "wali", feature: "dash_unit" },
  { id: "2026-12-31-pco_secretariat-teams", role: "pco_secretariat", feature: "teams" },
  { id: "2026-12-31-pco_secretariat-dash_unit", role: "pco_secretariat", feature: "dash_unit" },
  { id: "2026-12-31-pco_operations-teams", role: "pco_operations", feature: "teams" },
  { id: "2026-12-31-pco_operations-dash_unit", role: "pco_operations", feature: "dash_unit" },
  { id: "2026-12-31-pco_logistique-teams", role: "pco_logistique", feature: "teams" },
  { id: "2026-12-31-pco_logistique-dash_unit", role: "pco_logistique", feature: "dash_unit" },
  { id: "2026-12-31-pco_technique-teams", role: "pco_technique", feature: "teams" },
  { id: "2026-12-31-pco_technique-dash_unit", role: "pco_technique", feature: "dash_unit" },
  { id: "2026-12-31-pco_communication-teams", role: "pco_communication", feature: "teams" },
  { id: "2026-12-31-pco_communication-dash_unit", role: "pco_communication", feature: "dash_unit" },
  { id: "2026-12-31-wali-assignments", role: "wali", feature: "assignments" },
  { id: "2026-12-31-strategic-assignments", role: "strategic", feature: "assignments" },
  { id: "2026-12-31-wali-equipment", role: "wali", feature: "equipment" },
  { id: "2026-12-31-wali-personnel", role: "wali", feature: "personnel" },
  { id: "2026-12-31-pco_operations-assignments", role: "pco_operations", feature: "assignments" },
  { id: "2026-12-31-pco_operations-equipment", role: "pco_operations", feature: "equipment" },
  { id: "2026-12-31-pco_operations-personnel", role: "pco_operations", feature: "personnel" },
  { id: "2026-12-31-pco_logistique-assignments", role: "pco_logistique", feature: "assignments" },
  { id: "2026-12-31-pco_logistique-equipment", role: "pco_logistique", feature: "equipment" },
  { id: "2026-12-31-pco_secretariat-assignments", role: "pco_secretariat", feature: "assignments" },
  // Recherche d'un proche (ADR 0051).
  { id: "2026-12-31-admin-relatives", role: "admin", feature: "relatives" },
  { id: "2026-12-31-pct_chef-relatives", role: "pct_chef", feature: "relatives" },
  { id: "2026-12-31-pct_operations-relatives", role: "pct_operations", feature: "relatives" },
  // Communiqués de presse (ADR 0055).
  { id: "2026-12-31-admin-releases", role: "admin", feature: "releases" },
  { id: "2026-12-31-coia-releases", role: "coia", feature: "releases" },
  { id: "2026-12-31-strategic-releases", role: "strategic", feature: "releases" },
  { id: "2026-12-31-place_arme-releases", role: "place_arme", feature: "releases" },
  { id: "2026-12-31-far_chef-releases", role: "far_chef", feature: "releases" },
  { id: "2026-12-31-far_planification-releases", role: "far_planification", feature: "releases" },
  { id: "2026-12-31-far_operations-releases", role: "far_operations", feature: "releases" },
  { id: "2026-12-31-pct_chef-releases", role: "pct_chef", feature: "releases" },
  { id: "2026-12-31-interieur-releases", role: "interieur", feature: "releases" },
  { id: "2026-12-31-wali-releases", role: "wali", feature: "releases" },
  { id: "2026-12-31-pco_secretariat-releases", role: "pco_secretariat", feature: "releases" },
  { id: "2026-12-31-pco_operations-releases", role: "pco_operations", feature: "releases" },
  { id: "2026-12-31-pco_communication-releases", role: "pco_communication", feature: "releases" },
  // Périmètres, barrages et itinéraires (ADR 0057).
  { id: "2026-12-31-admin-tracings", role: "admin", feature: "tracings" },
  { id: "2026-12-31-coia-tracings", role: "coia", feature: "tracings" },
  { id: "2026-12-31-strategic-tracings", role: "strategic", feature: "tracings" },
  { id: "2026-12-31-place_arme-tracings", role: "place_arme", feature: "tracings" },
  { id: "2026-12-31-far_chef-tracings", role: "far_chef", feature: "tracings" },
  { id: "2026-12-31-far_planification-tracings", role: "far_planification", feature: "tracings" },
  { id: "2026-12-31-far_operations-tracings", role: "far_operations", feature: "tracings" },
  { id: "2026-12-31-far_logistique-tracings", role: "far_logistique", feature: "tracings" },
  { id: "2026-12-31-pct_chef-tracings", role: "pct_chef", feature: "tracings" },
  { id: "2026-12-31-pct_securite-tracings", role: "pct_securite", feature: "tracings" },
  { id: "2026-12-31-pct_operations-tracings", role: "pct_operations", feature: "tracings" },
  { id: "2026-12-31-pct_logistique-tracings", role: "pct_logistique", feature: "tracings" },
  { id: "2026-12-31-interieur-tracings", role: "interieur", feature: "tracings" },
  { id: "2026-12-31-wali-tracings", role: "wali", feature: "tracings" },
  { id: "2026-12-31-pco_secretariat-tracings", role: "pco_secretariat", feature: "tracings" },
  { id: "2026-12-31-pco_operations-tracings", role: "pco_operations", feature: "tracings" },
  { id: "2026-12-31-pco_logistique-tracings", role: "pco_logistique", feature: "tracings" },
  { id: "2026-12-31-pco_technique-tracings", role: "pco_technique", feature: "tracings" },
  { id: "2026-12-31-pco_communication-tracings", role: "pco_communication", feature: "tracings" },
  { id: "2026-12-31-resp_hospital-tracings", role: "resp_hospital", feature: "tracings" },
  { id: "2026-12-31-resp_field_hospital-tracings", role: "resp_field_hospital", feature: "tracings" },
  { id: "2026-12-31-resp_shelter-tracings", role: "resp_shelter", feature: "tracings" },
  { id: "2026-12-31-resp_morgue-tracings", role: "resp_morgue", feature: "tracings" },
  { id: "2026-12-31-resp_mobile_morgue-tracings", role: "resp_mobile_morgue", feature: "tracings" },
  { id: "2026-12-31-resp_unit-tracings", role: "resp_unit", feature: "tracings" },
  { id: "2026-12-31-admin-exercises", role: "admin", feature: "exercises" },
  { id: "2026-12-31-coia-exercises", role: "coia", feature: "exercises" },
  { id: "2026-12-31-strategic-exercises", role: "strategic", feature: "exercises" },
  { id: "2026-12-31-place_arme-exercises", role: "place_arme", feature: "exercises" },
  { id: "2026-12-31-far_chef-exercises", role: "far_chef", feature: "exercises" },
  { id: "2026-12-31-far_planification-exercises", role: "far_planification", feature: "exercises" },
  { id: "2026-12-31-far_operations-exercises", role: "far_operations", feature: "exercises" },
  { id: "2026-12-31-far_logistique-exercises", role: "far_logistique", feature: "exercises" },
  { id: "2026-12-31-pct_chef-exercises", role: "pct_chef", feature: "exercises" },
  { id: "2026-12-31-pct_securite-exercises", role: "pct_securite", feature: "exercises" },
  { id: "2026-12-31-pct_operations-exercises", role: "pct_operations", feature: "exercises" },
  { id: "2026-12-31-pct_logistique-exercises", role: "pct_logistique", feature: "exercises" },
  { id: "2026-12-31-interieur-exercises", role: "interieur", feature: "exercises" },
  { id: "2026-12-31-wali-exercises", role: "wali", feature: "exercises" },
  { id: "2026-12-31-pco_secretariat-exercises", role: "pco_secretariat", feature: "exercises" },
  { id: "2026-12-31-pco_operations-exercises", role: "pco_operations", feature: "exercises" },
  { id: "2026-12-31-pco_logistique-exercises", role: "pco_logistique", feature: "exercises" },
  { id: "2026-12-31-pco_technique-exercises", role: "pco_technique", feature: "exercises" },
  { id: "2026-12-31-pco_communication-exercises", role: "pco_communication", feature: "exercises" },
  { id: "2026-12-31-resp_hospital-exercises", role: "resp_hospital", feature: "exercises" },
  { id: "2026-12-31-resp_field_hospital-exercises", role: "resp_field_hospital", feature: "exercises" },
  { id: "2026-12-31-resp_shelter-exercises", role: "resp_shelter", feature: "exercises" },
  { id: "2026-12-31-resp_morgue-exercises", role: "resp_morgue", feature: "exercises" },
  { id: "2026-12-31-resp_mobile_morgue-exercises", role: "resp_mobile_morgue", feature: "exercises" },
  { id: "2026-12-31-resp_unit-exercises", role: "resp_unit", feature: "exercises" },
  { id: "2026-12-31-resp_equipment-exercises", role: "resp_equipment", feature: "exercises" },
  // Registre des scénarios (ADR 0100) : ceux qui commandent et leurs collaborateurs civils.
  { id: "2027-01-01-admin-scenarios", role: "admin", feature: "scenarios" },
  { id: "2027-01-01-coia-scenarios", role: "coia", feature: "scenarios" },
  { id: "2027-01-01-strategic-scenarios", role: "strategic", feature: "scenarios" },
  { id: "2027-01-01-place_arme-scenarios", role: "place_arme", feature: "scenarios" },
  { id: "2027-01-01-far_chef-scenarios", role: "far_chef", feature: "scenarios" },
  { id: "2027-01-01-far_planification-scenarios", role: "far_planification", feature: "scenarios" },
  { id: "2027-01-01-far_operations-scenarios", role: "far_operations", feature: "scenarios" },
  { id: "2027-01-01-far_logistique-scenarios", role: "far_logistique", feature: "scenarios" },
  { id: "2027-01-01-pct_chef-scenarios", role: "pct_chef", feature: "scenarios" },
  { id: "2027-01-01-pct_securite-scenarios", role: "pct_securite", feature: "scenarios" },
  { id: "2027-01-01-pct_operations-scenarios", role: "pct_operations", feature: "scenarios" },
  { id: "2027-01-01-pct_logistique-scenarios", role: "pct_logistique", feature: "scenarios" },
  { id: "2027-01-01-interieur-scenarios", role: "interieur", feature: "scenarios" },
  { id: "2027-01-01-wali-scenarios", role: "wali", feature: "scenarios" },
  { id: "2027-01-01-pco_secretariat-scenarios", role: "pco_secretariat", feature: "scenarios" },
  { id: "2027-01-01-pco_operations-scenarios", role: "pco_operations", feature: "scenarios" },
  { id: "2027-01-01-pco_logistique-scenarios", role: "pco_logistique", feature: "scenarios" },
  { id: "2027-01-01-pco_technique-scenarios", role: "pco_technique", feature: "scenarios" },
  { id: "2027-01-01-pco_communication-scenarios", role: "pco_communication", feature: "scenarios" },
  // Bons de travail : l'unité lit ceux qu'elle exécute, la logistique civile
  // tient les siens, les chefs de PC les suivent (ADR 0066).
  { id: "2026-12-31-resp_unit-workorders", role: "resp_unit", feature: "workorders" },
  { id: "2026-12-31-pco_logistique-workorders", role: "pco_logistique", feature: "workorders" },
  { id: "2026-12-31-far_chef-workorders", role: "far_chef", feature: "workorders" },
  { id: "2026-12-31-pct_chef-workorders", role: "pct_chef", feature: "workorders" },
  // Moyens suivis : chaque PC civil suit les siens, le responsable ceux de son entité (ADR 0067).
  { id: "2026-12-31-interieur-tracking", role: "interieur", feature: "tracking" },
  { id: "2026-12-31-wali-tracking", role: "wali", feature: "tracking" },
  { id: "2026-12-31-pco_secretariat-tracking", role: "pco_secretariat", feature: "tracking" },
  { id: "2026-12-31-pco_operations-tracking", role: "pco_operations", feature: "tracking" },
  { id: "2026-12-31-pco_logistique-tracking", role: "pco_logistique", feature: "tracking" },
  { id: "2026-12-31-resp_unit-tracking", role: "resp_unit", feature: "tracking" },
  { id: "2026-12-31-resp_hospital-tracking", role: "resp_hospital", feature: "tracking" },
  { id: "2026-12-31-resp_field_hospital-tracking", role: "resp_field_hospital", feature: "tracking" },
  // Croquis : tous ceux qui lisent la carte y dessinent (ADR 0088).
  { id: "2027-01-01-admin-sketches", role: "admin", feature: "sketches" },
  { id: "2027-01-01-coia-sketches", role: "coia", feature: "sketches" },
  { id: "2027-01-01-strategic-sketches", role: "strategic", feature: "sketches" },
  { id: "2027-01-01-place_arme-sketches", role: "place_arme", feature: "sketches" },
  { id: "2027-01-01-far_chef-sketches", role: "far_chef", feature: "sketches" },
  { id: "2027-01-01-far_planification-sketches", role: "far_planification", feature: "sketches" },
  { id: "2027-01-01-far_operations-sketches", role: "far_operations", feature: "sketches" },
  { id: "2027-01-01-far_logistique-sketches", role: "far_logistique", feature: "sketches" },
  { id: "2027-01-01-pct_chef-sketches", role: "pct_chef", feature: "sketches" },
  { id: "2027-01-01-pct_securite-sketches", role: "pct_securite", feature: "sketches" },
  { id: "2027-01-01-pct_operations-sketches", role: "pct_operations", feature: "sketches" },
  { id: "2027-01-01-pct_logistique-sketches", role: "pct_logistique", feature: "sketches" },
  { id: "2027-01-01-interieur-sketches", role: "interieur", feature: "sketches" },
  { id: "2027-01-01-wali-sketches", role: "wali", feature: "sketches" },
  { id: "2027-01-01-pco_secretariat-sketches", role: "pco_secretariat", feature: "sketches" },
  { id: "2027-01-01-pco_operations-sketches", role: "pco_operations", feature: "sketches" },
  { id: "2027-01-01-pco_logistique-sketches", role: "pco_logistique", feature: "sketches" },
  { id: "2027-01-01-pco_technique-sketches", role: "pco_technique", feature: "sketches" },
  { id: "2027-01-01-pco_communication-sketches", role: "pco_communication", feature: "sketches" },
  { id: "2027-01-01-resp_hospital-sketches", role: "resp_hospital", feature: "sketches" },
  { id: "2027-01-01-resp_field_hospital-sketches", role: "resp_field_hospital", feature: "sketches" },
  { id: "2027-01-01-resp_shelter-sketches", role: "resp_shelter", feature: "sketches" },
  { id: "2027-01-01-resp_morgue-sketches", role: "resp_morgue", feature: "sketches" },
  { id: "2027-01-01-resp_mobile_morgue-sketches", role: "resp_mobile_morgue", feature: "sketches" },
  { id: "2027-01-01-resp_unit-sketches", role: "resp_unit", feature: "sketches" },
  // Main courante : les PC la tiennent, ceux qui suivent l'opération la lisent (ADR 0090).
  { id: "2027-01-01-admin-logbook", role: "admin", feature: "logbook" },
  { id: "2027-01-01-coia-logbook", role: "coia", feature: "logbook" },
  { id: "2027-01-01-strategic-logbook", role: "strategic", feature: "logbook" },
  { id: "2027-01-01-place_arme-logbook", role: "place_arme", feature: "logbook" },
  { id: "2027-01-01-far_chef-logbook", role: "far_chef", feature: "logbook" },
  { id: "2027-01-01-far_planification-logbook", role: "far_planification", feature: "logbook" },
  { id: "2027-01-01-far_operations-logbook", role: "far_operations", feature: "logbook" },
  { id: "2027-01-01-far_logistique-logbook", role: "far_logistique", feature: "logbook" },
  { id: "2027-01-01-pct_chef-logbook", role: "pct_chef", feature: "logbook" },
  { id: "2027-01-01-pct_securite-logbook", role: "pct_securite", feature: "logbook" },
  { id: "2027-01-01-pct_operations-logbook", role: "pct_operations", feature: "logbook" },
  { id: "2027-01-01-pct_logistique-logbook", role: "pct_logistique", feature: "logbook" },
  { id: "2027-01-01-interieur-logbook", role: "interieur", feature: "logbook" },
  { id: "2027-01-01-wali-logbook", role: "wali", feature: "logbook" },
  { id: "2027-01-01-pco_secretariat-logbook", role: "pco_secretariat", feature: "logbook" },
  { id: "2027-01-01-pco_operations-logbook", role: "pco_operations", feature: "logbook" },
  { id: "2027-01-01-pco_logistique-logbook", role: "pco_logistique", feature: "logbook" },
  { id: "2027-01-01-pco_technique-logbook", role: "pco_technique", feature: "logbook" },
  { id: "2027-01-01-pco_communication-logbook", role: "pco_communication", feature: "logbook" },
];

/** Copie profonde des défauts (état initial modifiable). */
export function defaultRoleFeatures(): Record<Role, Record<string, boolean>> {
  return structuredClone(DEFAULT_ROLE_FEATURES);
}
