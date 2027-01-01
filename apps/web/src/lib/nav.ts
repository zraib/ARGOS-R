// ============================================================================
// IRIS — modèle de navigation
//
// La plateforme s'ouvre sur un accueil à QUATRE sections, et chaque écran
// appartient à une seule d'entre elles :
//
//   Anticipation  veiller, prévoir, planifier (ORSEC)
//   Capacité      les moyens opérationnels sur lesquels on peut compter
//   Opérations    la mosaïque des incidents et la conduite de chacun
//   Simulation    jouer un scénario avant qu'il n'arrive
//
// Les comptes, les réglages et le profil vivent à part, dans l'Administration.
//
// `key` est l'identifiant STABLE d'un écran : c'est lui que portent les
// interrupteurs de module et la matrice rôle → fonctionnalités de l'API. Il
// choisit aussi l'icône et le libellé ; `href` est la vraie route Next.js.
// Les anciennes adresses (`/hospinet`, `/map`…) sont redirigées — voir
// `legacy-routes.mjs` à la racine de l'application web.
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import { NAV_ICONS, UI_ICONS, TYPE_ICONS, KPI_ICONS } from "@/lib/icons";
import { AI_ENABLED } from "@/lib/ai/config";
import { RESPONSIBILITY_OF_ROLE, ROLES, type Role } from "@/lib/roles";
import { API_FEATURE_OF } from "@/lib/data/users";
import { mayRead, type Permissions } from "@/lib/permissions";

export type SectionKey = "anticipation" | "capacite" | "operations" | "simulation";
/** Une aire de navigation : l'une des quatre sections, ou l'administration. */
export type AreaKey = SectionKey | "admin";

export type NavKey =
  | "dashboard" | "incidents" | "map" | "seismic" | "dispatch" | "triage"
  | "equip" | "units" | "personnel" | "workorders"
  | "hospitals" | "ics" | "damage" | "shelters"
  | "orsec" | "plans" | "comms" | "reports" | "analytics" | "assistant" | "simulation"
  | "users" | "settings"
  | "myresp" | "supervision"
  // Bibliothèque de substances dangereuses (lot N-3).
  | "chemlib"
  // Traceurs GPS FMC920 (lot N-2).
  | "trackers"
  // Réseau opérationnel : unités + abris (lot OPSnet).
  | "opsnet"
  | "morgue"
  // Recherche d'un proche (ADR 0051).
  | "relatives"
  // Communiqués de presse (ADR 0055).
  | "releases"
  // Le briefing d'une opération (ADR 0091).
  | "briefing"
  // --- écrans nés avec les quatre sections ---
  /** Accueil d'Anticipation : la veille (vigilance, manques à traiter, couverture par les plans). */
  | "watch"
  /** Prévisions : aléas à sept jours d'une région, capacités à vingt-quatre heures. */
  | "prediction"
  /** Accueil de Capacité : synthèse des moyens. */
  | "capacity"
  /** Accueil d'Opérations : la mosaïque des incidents. */
  | "mosaic"
  /** Accueil de Simulation : le tableau de bord de ce qui a été joué. */
  | "simulators"
  /** Le registre des scénarios (ADR 0100). */
  | "scenarios"
  | "simNrbc" | "simFire" | "simFlood" | "simTsunami" | "simQuake" | "simAir"
  /** Le mode exercice (ADR 0060). */
  | "exercises"
  /** Accueil de l'administration. */
  | "admin";

export type GroupKey =
  | "veille" | "prevision" | "planification"
  | "ressources" | "responsabilites"
  | "conduite" | "moyens" | "victimes" | "suivi" | "liaison"
  | "entrainement" | "scenarios" | "modeles" | "referentiels"
  | "comptes";

export interface NavItem {
  key: NavKey;
  href: string;
  icon: string;
  /** Si présent, écran visible seulement pour ces rôles. */
  roles?: Role[];
  /**
   * Module dont dépend la visibilité (interrupteur + matrice de rôle) quand ce
   * n'est pas l'écran lui-même : un simulateur posé sur la carte suit la carte.
   */
  gate?: NavKey;
  /**
   * Permission de lecture sans laquelle le serveur ne sert pas les données de
   * l'écran (`"seismic:view"`). Un rôle qui ne la détient pas ne voit pas
   * l'écran ; tant que les permissions de la session sont inconnues, il reste.
   */
  needs?: string;
  /** L'écran occupe toute la surface utile (carte) : ni marge ni en-tête de page. */
  bleed?: boolean;
  /**
   * Le menu de la section est caché à l'ouverture, à toute largeur : l'écran
   * prend la place, et le bouton du menu le fait glisser par-dessus.
   */
  hidesMenu?: boolean;
  /**
   * Écran joignable (adresse, garde, fil d'Ariane) mais absent du menu : on y
   * arrive depuis un autre écran (les traceurs GPS depuis Moyens et équipement).
   */
  offMenu?: boolean;
  /** L'écran se réduit à l'opération suivie (ADR 0089) : le bandeau porte alors le choix de l'opération. */
  follows?: boolean;
}

export interface NavGroup {
  key: GroupKey;
  items: NavItem[];
}

export interface NavArea {
  key: AreaKey;
  href: string;
  icon: string;
  /** Page d'accueil de l'aire : toujours en tête du menu, hors groupe. */
  home: NavItem;
  groups: NavGroup[];
}

/** Les responsables d'entité : leur écran est « Ma responsabilité ». */
const RESPONSABLES: Role[] = ROLES.filter((r) => RESPONSIBILITY_OF_ROLE[r] !== undefined);

/**
 * Clés qui ne sont qu'un module de la matrice, sans écran à elles : les unités
 * se gèrent dans OPSnet depuis les registres de Capacité (ADR 0032), et la
 * situation nationale est un onglet de l'accueil d'Opérations (ADR 0089). Leurs
 * anciennes adresses y mènent (legacy-routes).
 */
export type ModuleOnlyKey = "units" | "dashboard";
/** Clé d'un écran : tout sauf un module sans écran. */
export type ScreenKey = Exclude<NavKey, ModuleOnlyKey>;

export const HREF: Record<ScreenKey, string> = {
  // --- Anticipation ---
  watch: "/anticipation",
  seismic: "/anticipation/sismologie",
  prediction: "/anticipation/prediction",
  analytics: "/anticipation/analytique",
  orsec: "/anticipation/orsec",
  plans: "/anticipation/plans",
  // --- Capacité ---
  capacity: "/capacite",
  personnel: "/capacite/personnel",
  opsnet: "/capacite/opsnet",
  trackers: "/capacite/traceurs",
  hospitals: "/capacite/hospinet",
  morgue: "/capacite/morgue",
  equip: "/capacite/moyens",
  shelters: "/capacite/abris",
  myresp: "/capacite/ma-responsabilite",
  supervision: "/capacite/supervision",
  // --- Opérations ---
  mosaic: "/operations",
  incidents: "/operations/incidents",
  map: "/operations/carte",
  briefing: "/operations/briefing",
  dispatch: "/operations/repartition",
  triage: "/operations/triage",
  relatives: "/operations/proches",
  workorders: "/operations/bons-de-travail",
  damage: "/operations/dommages",
  ics: "/operations/ics",
  reports: "/operations/rapports",
  comms: "/operations/communication",
  releases: "/operations/communiques",
  // --- Simulation ---
  simulators: "/simulation",
  scenarios: "/simulation/scenarios",
  simNrbc: "/simulation/nrbc",
  simFire: "/simulation/feux",
  simFlood: "/simulation/crues",
  simTsunami: "/simulation/tsunami",
  simQuake: "/simulation/seisme",
  simAir: "/simulation/trafic-aerien",
  simulation: "/simulation/epreuve",
  exercises: "/simulation/exercice",
  chemlib: "/simulation/substances",
  // --- Administration ---
  admin: "/administration",
  users: "/administration/utilisateurs",
  settings: "/administration/parametres",
  // L'assistant n'a pas d'écran : c'est la fenêtre flottante (⌘K). La clé
  // existe pour son interrupteur de module.
  assistant: "/assistant",
};

/** Adresse du profil (hors aire) et de l'accueil. */
export const PROFILE_HREF = "/profil";
export const HOME_HREF = "/";

/** Fiche d'un incident (tableau de bord de l'opération). */
export function incidentHref(id: string): string {
  return `${HREF.incidents}/${encodeURIComponent(id)}`;
}

/** Les signalements à confirmer : un volet du registre des incidents. */
export const SIGNALS_HREF = `${HREF.incidents}?vue=signalements`;

/** La prévision détaillée d'une région. */
export function forecastHref(region: string): string {
  return `${HREF.prediction}?region=${encodeURIComponent(region)}`;
}

/** La fiche d'un plan, ouverte dans le registre ; avec une opération, le déclenchement la propose d'office. */
export function planHref(id: string, incidentId?: string): string {
  return `${HREF.plans}?plan=${encodeURIComponent(id)}${incidentId ? `&operation=${encodeURIComponent(incidentId)}` : ""}`;
}

/** Ce que le registre a contre un aléa dans une région ; qui rédige les plans y commence celui qui manque. */
export function planGapHref(hazard: string, region: string): string {
  return `${HREF.plans}?aleas=${encodeURIComponent(hazard)}&region=${encodeURIComponent(region)}`;
}

/** Un séisme suivi, ouvert dans Sismologie. */
export function quakeHref(id: string): string {
  return `${HREF.seismic}?seisme=${encodeURIComponent(id)}`;
}

/** Un séisme à rejouer dans le simulateur : son épicentre, sa magnitude, la profondeur de son foyer. */
export function simQuakeHref(q: { ll: readonly [number, number]; mag: number; depth: number }): string {
  return `${HREF.simQuake}?ll=${q.ll[0]},${q.ll[1]}&m=${q.mag}&h=${q.depth}`;
}

/** Un point d'opération, ou un compte rendu, ouvert dans les rapports. */
export function reportHref(id: string, kind: "point" | "cr"): string {
  return `${HREF.reports}?${kind}=${encodeURIComponent(id)}`;
}

/** Un exercice, dans le registre. */
export function exerciseHref(id: string): string {
  return `${HREF.exercises}?ex=${encodeURIComponent(id)}`;
}

/** Ouvrir un exercice qui joue ce scénario : la fenêtre d'ouverture l'a déjà choisi (ADR 0108). */
export function exercisePlayHref(scenarioId: string): string {
  return `${HREF.exercises}?scenario=${encodeURIComponent(scenarioId)}`;
}

/** La fiche d'un scénario, ouverte dans le registre. */
export function scenarioHref(id: string): string {
  return `${HREF.scenarios}?scenario=${encodeURIComponent(id)}`;
}

/** La fiche d'une substance, ouverte dans le référentiel (ADR 0109). */
export function substanceHref(id: string): string {
  return `${HREF.chemlib}?fiche=${encodeURIComponent(id)}`;
}

/** Le simulateur de panache, ouvert sur une hypothèse qui part de cette substance (ADR 0109). */
export function plumeHref(substanceId: string): string {
  return `${HREF.simNrbc}?substance=${encodeURIComponent(substanceId)}`;
}

/** La fiche d'une morgue, au service morgue. */
export function morgueHref(id: string): string {
  return `${HREF.morgue}?site=${encodeURIComponent(id)}`;
}

/** La fiche d'une victime, sur l'écran de tri. */
export function victimHref(id: string): string {
  return `${HREF.triage}?fiche=${encodeURIComponent(id)}`;
}

/** La demande d'une famille, sur l'écran de recherche d'un proche. */
export function relativeHref(id: string): string {
  return `${HREF.relatives}?demande=${encodeURIComponent(id)}`;
}

/** Le briefing d'une opération, ou l'un de ceux qui y sont signés. */
export const briefingHref = (incidentId: string, id?: string): string => `${HREF.briefing}?incident=${encodeURIComponent(incidentId)}${id ? `&briefing=${encodeURIComponent(id)}` : ""}`;

/** Les formulaires ICS d'une opération, ou l'un d'eux. */
export const icsHref = (incidentId: string, id?: string): string => `${HREF.ics}?incident=${encodeURIComponent(incidentId)}${id ? `&fiche=${encodeURIComponent(id)}` : ""}`;

/** Une fiche du relevé des dommages. */
export const damageHref = (id: string): string => `${HREF.damage}?fiche=${encodeURIComponent(id)}`;

/** Un communiqué, ouvert dans le registre. */
export function releaseHref(id: string): string {
  return `${HREF.releases}?cp=${encodeURIComponent(id)}`;
}

/** Un bon de travail, ouvert dans le registre. */
export function orderHref(id: string): string {
  return `${HREF.workorders}?bon=${encodeURIComponent(id)}`;
}

/** Un traceur, montré dans son registre. */
export function trackerHref(id: string): string {
  return `${HREF.trackers}?traceur=${encodeURIComponent(id)}`;
}

/** Un canal, ouvert au centre de communication. */
export function channelHref(id: string): string {
  return `${HREF.comms}?canal=${encodeURIComponent(id)}`;
}

/** Les convois et les transports, sur le bureau de répartition. */
export const MOVEMENTS_HREF = `${HREF.dispatch}?vue=mouvements`;

/** Un convoi, ouvert dans les mouvements. */
export function movementHref(id: string): string {
  return `${MOVEMENTS_HREF}&mouvement=${encodeURIComponent(id)}`;
}

/** Les renforts classés pour une opération, sur le bureau de répartition. */
export function dispatchHref(incidentId: string): string {
  return `${HREF.dispatch}?incident=${encodeURIComponent(incidentId)}`;
}

/** Une demande de la file de répartition, ouverte sur le bureau. */
export function needHref(id: string): string {
  return `${HREF.dispatch}?besoin=${encodeURIComponent(id)}`;
}

const ICONS: Record<NavKey, string> = {
  watch: UI_ICONS.eye,
  seismic: NAV_ICONS.seismic,
  prediction: UI_ICONS.target,
  analytics: NAV_ICONS.analytics,
  orsec: NAV_ICONS.cmd,
  plans: NAV_ICONS.plans,
  capacity: NAV_ICONS.dashboard,
  units: NAV_ICONS.units,
  personnel: KPI_ICONS.personnel,
  opsnet: NAV_ICONS.opsnet,
  trackers: NAV_ICONS.trackers,
  hospitals: NAV_ICONS.hospitals,
  morgue: NAV_ICONS.morgue,
  equip: NAV_ICONS.res,
  shelters: NAV_ICONS.shelters,
  myresp: UI_ICONS.shield,
  supervision: UI_ICONS.shield,
  mosaic: NAV_ICONS.dashboard,
  incidents: NAV_ICONS.incidents,
  dashboard: UI_ICONS.flag,
  map: NAV_ICONS.map,
  dispatch: NAV_ICONS.dispatch,
  triage: NAV_ICONS.triage,
  relatives: UI_ICONS.search,
  releases: UI_ICONS.megaphone,
  briefing: UI_ICONS.easel,
  workorders: NAV_ICONS.dis,
  damage: NAV_ICONS.damage,
  ics: NAV_ICONS.plans,
  reports: NAV_ICONS.reports,
  comms: NAV_ICONS.comms,
  simulators: NAV_ICONS.dashboard,
  scenarios: NAV_ICONS.scenarios,
  simNrbc: UI_ICONS.nrbc,
  simFire: TYPE_ICONS.wildfire,
  simFlood: TYPE_ICONS.flood,
  simTsunami: TYPE_ICONS.tsunami,
  simQuake: TYPE_ICONS.earthquake,
  simAir: UI_ICONS.plane,
  simulation: UI_ICONS.sliders,
  exercises: UI_ICONS.flag,
  chemlib: NAV_ICONS.chemlib,
  admin: NAV_ICONS.settings,
  users: UI_ICONS.users,
  settings: NAV_ICONS.settings,
  assistant: UI_ICONS.copilot,
};

type ItemOptions = Omit<NavItem, "key" | "href" | "icon">;
const item = (key: ScreenKey, options: ItemOptions = {}): NavItem => ({ key, href: HREF[key], icon: ICONS[key], ...options });

/** Icônes des aires (trait) — les quatre sections ont aussi leur objet 3D. */
export const AREA_ICONS: Record<AreaKey, string> = {
  anticipation: UI_ICONS.eye,
  capacite: NAV_ICONS.units,
  operations: NAV_ICONS.incidents,
  simulation: NAV_ICONS.res,
  admin: NAV_ICONS.settings,
};

export const AREAS: NavArea[] = [
  {
    key: "anticipation",
    href: HREF.watch,
    icon: AREA_ICONS.anticipation,
    home: item("watch", { needs: "seismic:view" }),
    groups: [
      { key: "veille", items: [item("seismic", { needs: "seismic:view" })] },
      // Les prévisions lisent les mêmes sources que la veille et la sismologie.
      { key: "prevision", items: [item("prediction", { needs: "seismic:view" }), item("analytics")] },
      { key: "planification", items: [item("orsec"), item("plans")] },
    ],
  },
  {
    key: "capacite",
    href: HREF.capacity,
    icon: AREA_ICONS.capacite,
    home: item("capacity"),
    groups: [
      {
        key: "responsabilites",
        items: [
          // « Ma responsabilité » — visible des seuls rôles rattachés à une entité.
          item("myresp", { roles: RESPONSABLES }),
          // Supervision des responsabilités — réservée au Super Administrateur.
          item("supervision", { roles: ["superadmin"] }),
        ],
      },
      {
        // Les six registres de Capacité (ADR 0032), dans l'ordre de la demande :
        // chaque entité avec son personnel et ses véhicules, puis les deux
        // recherches de la station (personnes, moyens) qui engagent sur un incident.
        key: "ressources",
        items: [
          // OPSnet : toutes les unités et leur gestion ; suit le module Unités.
          item("opsnet", { gate: "units" }),
          item("hospitals"),
          item("shelters"),
          // Morgues, traceurs, NRBC et substances suivent la permission du
          // serveur : un écran qu'il refuserait de remplir n'est pas proposé.
          item("morgue", { needs: "morgue:view" }),
          item("personnel"),
          item("equip"),
          // Traceurs GPS : joints depuis Moyens et équipement.
          item("trackers", { needs: "tracking:view", offMenu: true }),
        ],
      },
    ],
  },
  {
    key: "operations",
    href: HREF.mosaic,
    icon: AREA_ICONS.operations,
    // L'accueil montre les opérations en cours : il suit le module Incidents.
    home: item("mosaic", { gate: "incidents" }),
    // Dans l'ordre d'une opération : la conduire, lui donner des moyens, prendre
    // en charge les victimes, rendre compte, se parler.
    groups: [
      { key: "conduite", items: [item("map", { bleed: true, hidesMenu: true }), item("incidents"), item("briefing", { needs: "logbook:view", follows: true })] },
      { key: "moyens", items: [item("dispatch", { follows: true }), item("workorders", { follows: true })] },
      { key: "victimes", items: [item("triage", { follows: true }), item("relatives", { needs: "relatives:view", follows: true })] },
      { key: "suivi", items: [item("reports", { follows: true }), item("damage", { follows: true }), item("ics", { follows: true })] },
      { key: "liaison", items: [item("comms", { bleed: true }), item("releases", { needs: "releases:view", follows: true })] },
    ],
  },
  {
    key: "simulation",
    href: HREF.simulators,
    icon: AREA_ICONS.simulation,
    // Un compte sans la carte, ou qui ne lit pas le registre des scénarios, n'a pas de modèle à ouvrir :
    // il arrive droit sur les exercices (ADR 0110).
    home: item("simulators", { gate: "map", needs: "scenarios:view" }),
    groups: [
      // Dans l'ordre du travail : on pose un scénario, on le calcule, on s'y exerce (ADR 0100).
      {
        key: "scenarios",
        items: [
          // Le registre : ce que la station a joué, et ce qu'elle en a retenu.
          item("scenarios", { needs: "scenarios:view" }),
          // L'épreuve des moyens hors de toute fiche : qui lit les scénarios la pose (ADR 0107).
          item("simulation", { needs: "scenarios:view" }),
        ],
      },
      {
        key: "modeles",
        items: [
          // Les modèles se jouent SUR la carte : ils suivent son interrupteur.
          item("simNrbc", { gate: "map", needs: "nrbc:view", bleed: true, hidesMenu: true }),
          // Le feu, la crue, le séisme et le tsunami se calculent dans le navigateur : aucune route du serveur ne les
          // garde. Ils s'ouvrent à qui lit le registre des scénarios, où vivent leurs hypothèses et leurs résultats
          // (ADR 0110) ; sans lui, on calculerait sans pouvoir ni lire ni garder.
          item("simFire", { gate: "map", needs: "scenarios:view", bleed: true, hidesMenu: true }),
          item("simFlood", { gate: "map", needs: "scenarios:view", bleed: true, hidesMenu: true }),
          // L'espace de modélisation : la carte prend la place, le menu glisse par-dessus (ADR 0101).
          item("simQuake", { gate: "map", needs: "scenarios:view", bleed: true, hidesMenu: true }),
          item("simTsunami", { gate: "map", needs: "scenarios:view", bleed: true, hidesMenu: true }),
          item("simAir", { gate: "map", needs: "aviation:view", bleed: true, hidesMenu: true }),
        ],
      },
      { key: "entrainement", items: [item("exercises", { needs: "exercises:view" })] },
      { key: "referentiels", items: [item("chemlib", { needs: "nrbc:view" })] },
    ],
  },
  {
    key: "admin",
    href: HREF.admin,
    icon: AREA_ICONS.admin,
    home: item("admin", { roles: ["superadmin", "admin"] }),
    groups: [
      {
        key: "comptes",
        items: [
          // Gestion des utilisateurs — Super Administrateur et Administrateur.
          item("users", { roles: ["superadmin", "admin"] }),
          // Paramètres — réservés au Super Administrateur.
          item("settings", { roles: ["superadmin"] }),
        ],
      },
    ],
  },
];

/** Les quatre sections de l'accueil, dans l'ordre de l'écran. */
export const SECTION_KEYS: SectionKey[] = ["anticipation", "capacite", "operations", "simulation"];
export const SECTIONS: NavArea[] = AREAS.filter((a) => a.key !== "admin");

/** Les écrans d'une aire, accueil en tête. */
export function areaItems(area: NavArea): NavItem[] {
  return [area.home, ...area.groups.flatMap((g) => g.items)];
}

/** Tous les écrans, à plat. */
export const NAV_ITEMS: NavItem[] = AREAS.flatMap(areaItems);

const ITEM_BY_KEY = new Map<NavKey, NavItem>(NAV_ITEMS.map((it) => [it.key, it]));
const AREA_BY_KEY = new Map<NavKey, AreaKey>(AREAS.flatMap((a) => areaItems(a).map((it) => [it.key, a.key] as const)));

export function navItem(key: NavKey): NavItem | null {
  return ITEM_BY_KEY.get(key) ?? null;
}
export function areaOf(key: NavKey): AreaKey | null {
  return AREA_BY_KEY.get(key) ?? null;
}
export function areaDef(key: AreaKey): NavArea {
  return AREAS.find((a) => a.key === key)!;
}

/** Ce qu'il faut savoir de la session pour décider de ce qu'elle voit. */
export interface NavContext {
  role: Role;
  /** Interrupteurs globaux de module (faux = coupé pour tout le monde). */
  flags: Record<string, boolean>;
  /** Matrice rôle → fonctionnalités servie par l'API. */
  roleFeatures: Partial<Record<Role, Record<string, boolean>>>;
  /** Permissions effectives du rôle actif (`/iam/me`) ; absentes ou `null` tant qu'elles ne sont pas lues. */
  permissions?: Permissions;
  /** L'onglet est dans un exercice (ADR 0060) : ce qui ne se fait que dans le réel n'y est pas. */
  exercise?: boolean;
}

/** Les écrans du réel seulement : les comptes, les réglages, et le registre des exercices lui-même. */
const REAL_ONLY: ReadonlySet<NavKey> = new Set<NavKey>(["admin", "users", "settings", "exercises"]);
/** Cet écran ne se trouve que dans le réel, et l'onglet est dans un exercice. */
export const keptForReal = (key: NavKey, ctx: NavContext): boolean => ctx.exercise === true && REAL_ONLY.has(key);

/** Le module est-il ouvert à ce rôle (interrupteur global + matrice) ? */
export function moduleEnabled(key: NavKey, ctx: NavContext): boolean {
  return ctx.flags[key] !== false && ctx.roleFeatures[ctx.role]?.[key] !== false;
}

/** Le droit de lecture qu'un écran demande : le sien s'il en nomme un, sinon celui de son module. */
function readOf(it: NavItem): string | null {
  if (it.needs) return it.needs;
  const feature = (API_FEATURE_OF as Partial<Record<NavKey, string>>)[it.gate ?? it.key];
  return feature ? `${feature}:view` : null;
}

/**
 * Un écran est visible s'il n'est pas réservé à d'autres rôles, si le rôle
 * détient la permission de lecture qu'il exige (`readOf`) et si son module (ou
 * celui dont il dépend) est ouvert. Le masquage n'est pas une sécurité —
 * l'API refuse de toute façon — mais un menu qui montre un cul-de-sac est un
 * défaut d'ergonomie.
 */
export function itemVisible(it: NavItem, ctx: NavContext): boolean {
  if (it.roles && !it.roles.includes(ctx.role)) return false;
  if (keptForReal(it.key, ctx)) return false;
  const read = readOf(it);
  if (read && !mayRead(ctx.permissions ?? null, read)) return false;
  return moduleEnabled(it.gate ?? it.key, ctx);
}

/**
 * Pourquoi un écran est fermé à la session, pour le dire sans se tromper de
 * raison : `module` quand l'administration a coupé l'écran pour tout le monde,
 * `map` quand c'est la carte qui le porte qui est coupée, `role` dans tous les
 * autres cas (écran réservé, permission de lecture absente, matrice du rôle).
 * `null` : l'écran est ouvert.
 */
export type Closure = "role" | "map" | "module";
export function closureOf(it: NavItem, ctx: NavContext): Closure | null {
  if (itemVisible(it, ctx)) return null;
  const gate = it.gate ?? it.key;
  // Ce qui est coupé pour tous ne s'ouvre à aucun rôle : cette raison passe avant les autres.
  if (ctx.flags[gate] === false) return gate === "map" && it.key !== "map" ? "map" : "module";
  return "role";
}

/** Les groupes d'une aire, réduits à ce que la session voit (groupes vides retirés). */
export function visibleGroups(area: NavArea, ctx: NavContext): NavGroup[] {
  return area.groups
    .map((g) => ({ ...g, items: g.items.filter((it) => !it.offMenu && itemVisible(it, ctx)) }))
    .filter((g) => g.items.length > 0);
}

/**
 * Une aire est ouverte à la session s'il lui reste au moins un écran : une
 * aire réduite à sa page d'accueil n'a rien à offrir.
 */
export function areaVisible(area: NavArea, ctx: NavContext): boolean {
  if (area.home.roles && !area.home.roles.includes(ctx.role)) return false;
  return visibleGroups(area, ctx).length > 0;
}

/**
 * Où mène l'entrée d'une aire : sa page d'accueil, ou son premier écran ouvert
 * quand le module de l'accueil est coupé pour la session (Opérations sans le
 * module Incidents garde sa messagerie et ses rapports).
 */
export function areaEntryHref(area: NavArea, ctx: NavContext): string {
  if (itemVisible(area.home, ctx)) return area.href;
  return visibleGroups(area, ctx)[0]?.items[0]?.href ?? area.href;
}

/**
 * Modules pilotables par feature flag (§6.15). La situation nationale et les
 * Paramètres restent toujours actifs. `assistant` suit le flag de build AI_ENABLED.
 */
export const FLAGGABLE_KEYS: NavKey[] = [
  "incidents", "map", "seismic", "dispatch", "triage",
  "equip", "units", "personnel", "workorders",
  "hospitals", "ics", "damage", "shelters",
  "orsec", "plans", "comms", "reports", "analytics", "assistant", "simulation",
];

export const DEFAULT_FLAGS: Record<string, boolean> = Object.fromEntries(
  FLAGGABLE_KEYS.map((k) => [k, k === "assistant" ? AI_ENABLED : true]),
);

/**
 * Clé de navigation d'un chemin.
 *
 * Le chemin le plus LONG l'emporte : « /operations/carte » appartient à `map`,
 * pas à l'accueil de la section dont il porte le préfixe.
 */
export function keyForPath(pathname: string): ScreenKey | null {
  let meilleur: [ScreenKey, string] | null = null;
  for (const e of Object.entries(HREF) as [ScreenKey, string][]) {
    const [, href] = e;
    if ((pathname === href || pathname.startsWith(href + "/")) && (!meilleur || href.length > meilleur[1].length)) meilleur = e;
  }
  return meilleur ? meilleur[0] : null;
}

/** L'aire à laquelle appartient un chemin (`null` : accueil, profil, inconnu). */
export function areaForPath(pathname: string): AreaKey | null {
  const key = keyForPath(pathname);
  if (key) return areaOf(key);
  for (const a of AREAS) if (pathname === a.href || pathname.startsWith(a.href + "/")) return a.key;
  return null;
}

/**
 * Module qui garde un chemin (pour la garde de route) : l'écran lui-même, ou
 * le module dont il dépend. `null` : rien à garder.
 */
export function gateForPath(pathname: string): NavItem | null {
  const key = keyForPath(pathname);
  return key ? navItem(key) : null;
}

/**
 * Cette adresse s'ouvre-t-elle à la session ? La même règle que le menu et que
 * la garde de route : un lien, un bouton ou une alerte qui mène à un écran le
 * demande d'abord, sinon il finit sur « Écran non ouvert à votre rôle ».
 */
export function opensHref(href: string, ctx: NavContext): boolean {
  const it = gateForPath(href.split(/[?#]/)[0]);
  return it === null || itemVisible(it, ctx);
}

const LABEL_KEYS: Record<NavKey, keyof Dict> = {
  dashboard: "nav_dash", incidents: "nav_inc_list", map: "nav_map", seismic: "nav_seismic", dispatch: "nav_dispatch", triage: "nav_triage",
  equip: "nav_equip", units: "nav_units", personnel: "nav_pers", workorders: "nav_wo",
  hospitals: "nav_hosp", ics: "nav_ics", damage: "nav_damage", shelters: "nav_shelters",
  orsec: "nav_orsec", plans: "nav_plans", comms: "nav_comms", reports: "nav_reports", analytics: "nav_analytics", assistant: "nav_assistant", simulation: "nav_simulation", users: "nav_users", settings: "nav_settings", myresp: "nav_myresp", supervision: "nav_supervision",
  chemlib: "nav_chemlib", trackers: "nav_trackers", opsnet: "nav_opsnet", morgue: "nav_morgue", relatives: "nav_relatives", releases: "nav_releases", briefing: "nav_briefing",
  watch: "nav_watch", prediction: "nav_prediction", capacity: "nav_capacity", mosaic: "nav_mosaic",
  simulators: "nav_simulators", scenarios: "nav_scenarios", simNrbc: "nav_sim_nrbc", simFire: "nav_sim_fire", simFlood: "nav_sim_flood", simTsunami: "nav_sim_tsunami", simQuake: "nav_sim_quake", simAir: "nav_sim_air", exercises: "nav_exercises",
  admin: "nav_admin_home",
};

const AREA_LABEL_KEYS: Record<AreaKey, keyof Dict> = {
  anticipation: "sec_anticipation",
  capacite: "sec_capacite",
  operations: "sec_operations",
  simulation: "sec_simulation",
  admin: "nav_admin",
};

const GROUP_LABEL_KEYS: Record<GroupKey, keyof Dict> = {
  veille: "grp_veille", prevision: "grp_prevision", planification: "grp_planification",
  ressources: "grp_ressources", responsabilites: "grp_responsabilites",
  conduite: "grp_conduite", moyens: "grp_moyens", victimes: "grp_victimes", suivi: "grp_suivi", liaison: "grp_liaison",
  entrainement: "grp_entrainement", scenarios: "grp_scenarios", modeles: "grp_modeles", referentiels: "grp_referentiels",
  comptes: "grp_comptes",
};

export function navLabel(key: NavKey, t: Dict): string {
  return t[LABEL_KEYS[key]];
}
export function areaLabel(key: AreaKey, t: Dict): string {
  return t[AREA_LABEL_KEYS[key]];
}
export function groupLabel(key: GroupKey, t: Dict): string {
  return t[GROUP_LABEL_KEYS[key]];
}

/**
 * Une fiche vit SOUS son écran (un incident sous le registre) : l'adresse donne
 * alors l'écran parent et la référence de la fiche, lue telle quelle si elle
 * est mal encodée. Nul hors fiche.
 */
export function detailOf(pathname: string): { parent: string; ref: string } | null {
  const key = keyForPath(pathname);
  if (!key || !pathname.startsWith(HREF[key] + "/")) return null;
  const segment = pathname.slice(HREF[key].length + 1).split("/")[0];
  try {
    return { parent: HREF[key], ref: decodeURIComponent(segment) };
  } catch {
    return { parent: HREF[key], ref: segment };
  }
}

/** Résout un chemin vers le libellé de l'écran courant (titre de page, onglet). */
export function screenTitle(pathname: string, t: Dict, label: (key: NavKey) => string = (k) => navLabel(k, t)): string {
  if (pathname === PROFILE_HREF || pathname.startsWith(PROFILE_HREF + "/")) return t.pr_title;
  const key = keyForPath(pathname);
  return key ? label(key) : t.nav_home;
}

/**
 * Titre de l'onglet du navigateur : la fiche ou l'écran, puis sa section quand
 * le libellé seul ne dit pas où l'on est (« Vue d'ensemble · Capacité »).
 */
export function documentTitle(pathname: string, t: Dict, label?: (key: NavKey) => string): string {
  const ecran = detailOf(pathname)?.ref ?? screenTitle(pathname, t, label);
  const aire = areaForPath(pathname);
  const section = aire ? areaLabel(aire, t) : null;
  return section && section !== ecran ? `${ecran} · ${section}` : ecran;
}
