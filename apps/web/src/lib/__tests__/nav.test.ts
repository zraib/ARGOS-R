import { describe, expect, it } from "vitest";
import {
  AREAS,
  FLAGGABLE_KEYS,
  HREF,
  NAV_ITEMS,
  SECTIONS,
  SECTION_KEYS,
  areaDef,
  areaEntryHref,
  areaForPath,
  areaLabel,
  areaOf,
  areaVisible,
  closureOf,
  detailOf,
  documentTitle,
  gateForPath,
  groupLabel,
  incidentHref,
  itemVisible,
  keptForReal,
  keyForPath,
  navItem,
  navLabel,
  screenTitle,
  visibleGroups,
  type NavContext,
  type NavKey,
} from "@/lib/nav";
import { ROLES, type Role } from "@/lib/roles";
import { DEFAULT_ROLE_FEATURES, MODULE_FEATURES } from "@/lib/data/users";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import { LEGACY_ROUTES, legacyRedirects } from "../../../legacy-routes.mjs";

// ============================================================================
// Navigation — quatre sections, et les règles qui décident QUI voit QUOI.
// Le masquage n'est pas une sécurité (l'API refuse), mais un menu qui montre
// un cul-de-sac à un rôle est un défaut d'ergonomie qu'un test attrape.
// ============================================================================

const ctx = (role: Role, flags: Record<string, boolean> = {}): NavContext => ({ role, flags, roleFeatures: DEFAULT_ROLE_FEATURES });
const RESPONSABLES: Role[] = ["resp_hospital", "resp_field_hospital", "resp_unit", "resp_shelter", "resp_morgue", "resp_mobile_morgue", "resp_equipment"];

describe("structure", () => {
  it("la plateforme a quatre sections, dans l'ordre de l'accueil, et l'administration à part", () => {
    expect(SECTION_KEYS).toEqual(["anticipation", "capacite", "operations", "simulation"]);
    expect(SECTIONS.map((s) => s.key)).toEqual(SECTION_KEYS);
    expect(AREAS.map((a) => a.key)).toEqual([...SECTION_KEYS, "admin"]);
  });

  it("chaque chemin est unique", () => {
    const hrefs = Object.values(HREF);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("chaque écran appartient à une seule section, et à une seule place", () => {
    const keys = NAV_ITEMS.map((it) => it.key);
    expect(new Set(keys).size).toBe(keys.length);
    // Seul l'assistant n'a pas d'écran : c'est la fenêtre flottante.
    const sansEcran = (Object.keys(HREF) as NavKey[]).filter((k) => !keys.includes(k));
    expect(sansEcran).toEqual(["assistant"]);
  });

  it("le chemin d'un écran commence par celui de sa section", () => {
    for (const area of AREAS) {
      expect(area.home.href).toBe(area.href);
      for (const g of area.groups) for (const it of g.items) expect(it.href.startsWith(area.href + "/"), it.key).toBe(true);
    }
  });

  it("le rangement suit la demande : veille, prédiction et ORSEC en Anticipation…", () => {
    expect(areaOf("seismic")).toBe("anticipation");
    expect(areaOf("prediction")).toBe("anticipation");
    expect(areaOf("orsec")).toBe("anticipation");
    for (const k of ["opsnet", "hospitals", "shelters", "morgue", "personnel", "equip"] as const) expect(areaOf(k), k).toBe("capacite");
    for (const k of ["mosaic", "incidents", "map", "dispatch", "triage"] as const) expect(areaOf(k), k).toBe("operations");
    for (const k of ["simNrbc", "simFire", "simFlood", "simTsunami", "simAir"] as const) expect(areaOf(k), k).toBe("simulation");
    for (const k of ["users", "settings"] as const) expect(areaOf(k), k).toBe("admin");
  });

  it("chaque écran, section et groupe a un libellé", () => {
    for (const it of NAV_ITEMS) expect(navLabel(it.key, FR_DICT), it.key).toBeTruthy();
    for (const a of AREAS) {
      expect(areaLabel(a.key, FR_DICT), a.key).toBeTruthy();
      for (const g of a.groups) expect(groupLabel(g.key, FR_DICT), g.key).toBeTruthy();
    }
  });

  it("les modules pilotables de l'API gardent leur clé", () => {
    // Ces noms sont ceux de la matrice rôle → fonctionnalités et des
    // interrupteurs servis par l'API : les renommer couperait le lien.
    // Un module a son écran, ou garde celui qui le remplace (les unités → OPSnet).
    // La situation nationale est un onglet de l'accueil d'Opérations (ADR 0089).
    const garde = (k: NavKey) => (k === "dashboard" ? HREF.mosaic : k in HREF ? HREF[k as keyof typeof HREF] : NAV_ITEMS.find((it) => it.gate === k)?.href);
    for (const k of MODULE_FEATURES) expect(garde(k), k).toBeDefined();
    for (const k of FLAGGABLE_KEYS) expect(garde(k), k).toBeDefined();
    expect(garde("units")).toBe("/capacite/opsnet");
  });
});

describe("chemins", () => {
  it("keyForPath retrouve la clé d'un chemin et de ses sous-chemins", () => {
    expect(keyForPath("/simulation/substances")).toBe("chemlib");
    expect(keyForPath("/capacite/traceurs")).toBe("trackers");
    expect(keyForPath("/capacite/opsnet")).toBe("opsnet");
    expect(keyForPath("/operations/incidents/INC-7")).toBe("incidents");
    expect(keyForPath("/inconnu")).toBeNull();
    expect(keyForPath("/")).toBeNull();
  });

  it("le chemin le plus long l'emporte", () => {
    expect(keyForPath("/capacite/ma-responsabilite")).toBe("myresp");
    expect(keyForPath("/operations")).toBe("mosaic");
    expect(keyForPath("/operations/carte")).toBe("map");
    expect(keyForPath("/simulation")).toBe("simulators");
    expect(keyForPath("/simulation/epreuve")).toBe("simulation");
  });

  it("areaForPath donne la section d'un chemin, rien pour l'accueil et le profil", () => {
    expect(areaForPath("/anticipation/orsec")).toBe("anticipation");
    expect(areaForPath("/capacite")).toBe("capacite");
    expect(areaForPath("/operations/incidents/INC-7")).toBe("operations");
    expect(areaForPath("/simulation/feux")).toBe("simulation");
    expect(areaForPath("/administration/utilisateurs")).toBe("admin");
    expect(areaForPath("/")).toBeNull();
    expect(areaForPath("/profil")).toBeNull();
  });

  it("la fiche d'un incident vit sous la liste des incidents", () => {
    expect(incidentHref("INC 7/a")).toBe("/operations/incidents/INC%207%2Fa");
  });

  it("screenTitle nomme l'écran, le profil, et retombe sur l'accueil", () => {
    expect(screenTitle("/capacite/opsnet", FR_DICT)).toBe(FR_DICT.nav_opsnet);
    expect(screenTitle("/profil", FR_DICT)).toBe(FR_DICT.pr_title);
    expect(screenTitle("/nulle-part", FR_DICT)).toBe(FR_DICT.nav_home);
  });

  it("seuls les écrans posés sur la carte et le centre de communication sont en plein cadre", () => {
    const bleed = NAV_ITEMS.filter((it) => it.bleed).map((it) => it.key).sort();
    expect(bleed).toEqual(["comms", "map", "simAir", "simFire", "simFlood", "simNrbc", "simQuake", "simTsunami"]);
  });
});

describe("visibilité", () => {
  it("les restrictions de rôle ne citent que des rôles existants", () => {
    for (const it of NAV_ITEMS) for (const r of it.roles ?? []) expect(ROLES).toContain(r);
  });

  it("un écran gardé par `nrbc:view`, `tracking:view` ou `morgue:view` suit la permission accordée, pas une liste de rôles", () => {
    // Le montrer sans la permission serait un cul-de-sac (403 puis liste vide).
    for (const [key, permission] of [["chemlib", "nrbc:view"], ["simNrbc", "nrbc:view"], ["trackers", "tracking:view"], ["morgue", "morgue:view"]] as const) {
      const it = navItem(key)!;
      expect(it.needs, key).toBe(permission);
      expect(it.roles, key).toBeUndefined();
      // Le Responsable Équipement n'a pas la carte : les simulateurs, qui s'y jouent, lui restent fermés.
      for (const r of RESPONSABLES.filter((x) => x !== "resp_equipment")) {
        expect(itemVisible(it, { ...ctx(r), permissions: ["map:view"] }), `${key} / ${r}`).toBe(false);
        expect(itemVisible(it, { ...ctx(r), permissions: ["map:view", permission] }), `${key} / ${r}`).toBe(true);
      }
    }
  });

  it("l'administration n'est ouverte qu'aux administrateurs, les paramètres qu'au super administrateur", () => {
    const admin = areaDef("admin");
    for (const role of ROLES) expect(areaVisible(admin, ctx(role)), role).toBe(role === "superadmin" || role === "admin");
    expect(itemVisible(navItem("settings")!, ctx("admin"))).toBe(false);
    expect(itemVisible(navItem("settings")!, ctx("superadmin"))).toBe(true);
    expect(itemVisible(navItem("supervision")!, ctx("admin"))).toBe(false);
  });

  it("« Ma responsabilité » n'apparaît qu'aux responsables d'entité", () => {
    for (const role of ROLES) expect(itemVisible(navItem("myresp")!, ctx(role)), role).toBe(RESPONSABLES.includes(role));
  });

  it("chaque rôle ouvre les quatre sections, aucune n'est vide", () => {
    // Tous les rôles lisent la carte depuis l'ADR 0040 : plus de section verrouillée.
    for (const role of ROLES) {
      for (const section of SECTIONS) {
        expect(areaVisible(section, ctx(role)), `${role} / ${section.key}`).toBe(true);
        expect(visibleGroups(section, ctx(role)).every((g) => g.items.length > 0)).toBe(true);
      }
    }
  });

  it("sans les incidents, on entre dans les Opérations par le premier écran ouvert", () => {
    // Module coupé : la mosaïque se ferme, la section s'ouvre sur la carte.
    const operations = areaDef("operations");
    expect(itemVisible(operations.home, ctx("resp_shelter", { incidents: false }))).toBe(false);
    expect(areaEntryHref(operations, ctx("resp_shelter", { incidents: false }))).toBe(HREF.map);
    expect(areaEntryHref(operations, ctx("pco_operations"))).toBe(HREF.mosaic);
  });

  it("un écran qui exige une permission de lecture suit celles du rôle, une fois connues", () => {
    const avec = (role: Role, permissions: NavContext["permissions"]): NavContext => ({ ...ctx(role), permissions });
    const sismo = navItem("seismic")!;
    const air = navItem("simAir")!;
    // Inconnues (pas encore lues) : l'écran reste, le serveur tranchera.
    expect(itemVisible(sismo, ctx("pct_logistique"))).toBe(true);
    expect(itemVisible(sismo, avec("pct_logistique", null))).toBe(true);
    // Connues : sans la permission, l'écran sort du menu.
    expect(itemVisible(sismo, avec("pct_logistique", ["incidents:view", "map:view"]))).toBe(false);
    expect(itemVisible(sismo, avec("pco_operations", ["seismic:view"]))).toBe(true);
    expect(itemVisible(sismo, avec("superadmin", "*"))).toBe(true);
    // L'épreuve des moyens se pose avec le droit de lire les scénarios, quel que soit le rôle (ADR 0107).
    const epreuve = navItem("simulation")!;
    expect(epreuve.href).toBe("/simulation/epreuve");
    expect(itemVisible(epreuve, avec("wali", ["scenarios:view"]))).toBe(true);
    expect(itemVisible(epreuve, avec("pct_logistique", ["scenarios:view"]))).toBe(true);
    expect(itemVisible(epreuve, avec("resp_hospital", ["hospinet:view"]))).toBe(false);
    expect(itemVisible(air, avec("resp_unit", ["map:view"]))).toBe(false);
    expect(itemVisible(air, avec("pco_operations", ["map:view", "aviation:view"]))).toBe(true);
  });

  it("un modèle calculé dans le navigateur suit le registre des scénarios : sans lui, la section s'ouvre sur les exercices (ADR 0110)", () => {
    const avec = (role: Role, permissions: NavContext["permissions"]): NavContext => ({ ...ctx(role), permissions });
    const simulation = areaDef("simulation");
    // Le responsable d'un hôpital ne lit pas le registre : il calculerait sans pouvoir ni relire ni garder.
    const responsable = avec("resp_hospital", ["map:view", "hospinet:view", "exercises:view"]);
    const planification = avec("far_planification", ["map:view", "scenarios:view", "exercises:view"]);
    for (const key of ["simFire", "simFlood", "simQuake", "simTsunami"] as const) {
      expect(itemVisible(navItem(key)!, responsable), key).toBe(false);
      expect(itemVisible(navItem(key)!, planification), key).toBe(true);
    }
    expect(visibleGroups(simulation, responsable).flatMap((g) => g.items.map((it) => it.key))).toEqual(["exercises"]);
    expect(itemVisible(simulation.home, responsable)).toBe(false);
    expect(areaEntryHref(simulation, responsable)).toBe(HREF.exercises);
    expect(areaEntryHref(simulation, planification)).toBe(HREF.simulators);
    // Le registre ouvert à un rôle par l'administration lui ouvre les modèles avec lui.
    expect(itemVisible(navItem("simQuake")!, avec("resp_hospital", ["map:view", "scenarios:view"]))).toBe(true);
  });

  it("closureOf dit pourquoi un écran est fermé, sans se tromper de raison", () => {
    const avec = (role: Role, permissions: NavContext["permissions"]): NavContext => ({ ...ctx(role), permissions });
    expect(closureOf(navItem("simFire")!, ctx("superadmin"))).toBeNull();
    // La carte coupée pour tous : le simulateur le dit, et la carte elle-même est un module coupé.
    expect(closureOf(navItem("simFire")!, ctx("superadmin", { map: false }))).toBe("map");
    expect(closureOf(navItem("map")!, ctx("superadmin", { map: false }))).toBe("module");
    expect(closureOf(navItem("simulation")!, ctx("superadmin", { simulation: false }))).toBe("module");
    // La carte est là, c'est le rôle qui ne lit pas : ne pas accuser la carte.
    expect(closureOf(navItem("simNrbc")!, avec("resp_hospital", ["map:view"]))).toBe("role");
    expect(closureOf(navItem("simFire")!, avec("resp_hospital", ["map:view"]))).toBe("role");
    // La matrice retire la carte au responsable d'un parc : c'est encore son rôle, pas un interrupteur.
    expect(closureOf(navItem("simFire")!, ctx("resp_equipment"))).toBe("role");
    expect(closureOf(navItem("admin")!, ctx("wali"))).toBe("role");
  });

  it("un module coupé disparaît du menu, avec les écrans qui en dépendent", () => {
    const sansCarte = ctx("superadmin", { map: false });
    expect(itemVisible(navItem("map")!, sansCarte)).toBe(false);
    // Les simulateurs se jouent sur la carte : ils la suivent.
    for (const key of ["simNrbc", "simFire", "simFlood", "simTsunami", "simAir"] as const) expect(itemVisible(navItem(key)!, sansCarte), key).toBe(false);
    expect(itemVisible(navItem("simulation")!, sansCarte)).toBe(true);
    // La mosaïque montre les incidents : elle suit leur interrupteur.
    expect(itemVisible(navItem("mosaic")!, ctx("superadmin", { incidents: false }))).toBe(false);
  });

  it("la matrice rôle → fonctionnalités ferme un écran à un rôle sans le fermer aux autres", () => {
    // Par défaut, la Cellule communication n'a ni la répartition ni le triage,
    // et l'équipe sécurité lit la répartition sans le triage.
    expect(itemVisible(navItem("dispatch")!, ctx("pco_communication"))).toBe(false);
    expect(itemVisible(navItem("triage")!, ctx("pco_communication"))).toBe(false);
    expect(itemVisible(navItem("dispatch")!, ctx("pct_securite"))).toBe(true);
    expect(itemVisible(navItem("triage")!, ctx("pct_securite"))).toBe(false);
    expect(itemVisible(navItem("dispatch")!, ctx("pco_operations"))).toBe(true);
    expect(itemVisible(navItem("hospitals")!, ctx("pct_securite"))).toBe(true);
  });

  it("dans un exercice, ce qui ne se fait que dans le réel sort du menu", () => {
    const reel = ctx("superadmin");
    const exercice = { ...reel, exercise: true };
    for (const key of ["users", "settings", "exercises"] as const) {
      expect(itemVisible(navItem(key)!, reel), key).toBe(true);
      expect(itemVisible(navItem(key)!, exercice), key).toBe(false);
      expect(keptForReal(key, reel), key).toBe(false);
      expect(keptForReal(key, exercice), key).toBe(true);
    }
    const autres = NAV_ITEMS.filter((it) => itemVisible(it, reel) && !itemVisible(it, exercice)).map((it) => it.key).sort();
    expect(autres).toEqual(["admin", "exercises", "settings", "users"]);
  });

  it("gateForPath rend l'écran qui garde un chemin", () => {
    expect(gateForPath("/simulation/feux")?.gate).toBe("map");
    expect(gateForPath("/operations")?.gate).toBe("incidents");
    expect(gateForPath("/capacite/hospinet")?.key).toBe("hospitals");
    expect(gateForPath("/profil")).toBeNull();
  });
});

describe("anciennes adresses", () => {
  const vivantes = new Set(Object.values(HREF));

  it("chaque ancienne adresse mène à un écran qui existe", () => {
    for (const [ancienne, nouvelle] of Object.entries(LEGACY_ROUTES)) expect(vivantes.has(nouvelle), `${ancienne} → ${nouvelle}`).toBe(true);
  });

  it("aucune ancienne adresse ne masque une adresse vivante", () => {
    const racines = new Set([...AREAS.map((a) => a.href), "/profil", "/"]);
    for (const ancienne of Object.keys(LEGACY_ROUTES)) {
      expect(racines.has(ancienne), ancienne).toBe(false);
      for (const href of vivantes) expect(href === ancienne || href.startsWith(ancienne + "/"), `${ancienne} masque ${href}`).toBe(false);
    }
  });

  it("la fiche d'un incident perd son suffixe avant la règle générale", () => {
    const regles = legacyRedirects();
    expect(regles[0]).toEqual({ source: "/incidents/:id/dashboard", destination: "/operations/incidents/:id", permanent: false });
    // Une règle pour le chemin, une pour ses sous-chemins.
    expect(regles).toHaveLength(1 + 2 * Object.keys(LEGACY_ROUTES).length);
    expect(regles.every((r) => r.permanent === false)).toBe(true);
  });
});

describe("entrée d'une section", () => {
  const operations = areaDef("operations");

  it("mène à la page d'accueil de la section quand elle est ouverte", () => {
    for (const section of SECTIONS) expect(areaEntryHref(section, ctx("superadmin")), section.key).toBe(section.href);
  });

  it("mène au premier écran ouvert quand le module de l'accueil est coupé", () => {
    const sansIncidents = ctx("superadmin", { incidents: false });
    const entree = areaEntryHref(operations, sansIncidents);
    expect(entree).not.toBe(operations.href);
    expect(visibleGroups(operations, sansIncidents).flatMap((g) => g.items.map((it) => it.href))).toContain(entree);
  });
});

describe("titre de l'onglet", () => {
  it("nomme l'écran et sa section", () => {
    expect(documentTitle(HREF.hospitals, FR_DICT)).toBe(`${navLabel("hospitals", FR_DICT)} · ${areaLabel("capacite", FR_DICT)}`);
    expect(documentTitle("/capacite", FR_DICT)).toBe(`${navLabel("capacity", FR_DICT)} · ${areaLabel("capacite", FR_DICT)}`);
  });

  it("nomme la fiche par sa référence", () => {
    expect(detailOf(incidentHref("INC-2612"))).toEqual({ parent: HREF.incidents, ref: "INC-2612" });
    expect(detailOf(HREF.incidents)).toBeNull();
    expect(documentTitle(incidentHref("INC-2612"), FR_DICT)).toBe(`INC-2612 · ${areaLabel("operations", FR_DICT)}`);
    // Une référence mal encodée est rendue telle quelle, sans erreur.
    expect(detailOf(`${HREF.incidents}/%E0%A4%A`)?.ref).toBe("%E0%A4%A");
  });
});
