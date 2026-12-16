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
  detailOf,
  documentTitle,
  gateForPath,
  groupLabel,
  incidentHref,
  itemVisible,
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
const RESPONSABLES: Role[] = ["resp_hospital", "resp_unit", "resp_shelter", "resp_morgue", "resp_equipment"];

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
    for (const k of ["simNrbc", "simFire", "simFlood", "simAir"] as const) expect(areaOf(k), k).toBe("simulation");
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
    const garde = (k: NavKey) => (k in HREF ? HREF[k as keyof typeof HREF] : NAV_ITEMS.find((it) => it.gate === k)?.href);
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
    expect(keyForPath("/capacite/ma-responsabilite/gestion")).toBe("myrespManage");
    expect(keyForPath("/operations")).toBe("mosaic");
    expect(keyForPath("/operations/carte")).toBe("map");
    expect(keyForPath("/simulation")).toBe("simulators");
    expect(keyForPath("/simulation/what-if")).toBe("simulation");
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

  it("seuls les écrans posés sur la carte sont en plein cadre", () => {
    const bleed = NAV_ITEMS.filter((it) => it.bleed).map((it) => it.key).sort();
    expect(bleed).toEqual(["map", "simAir", "simFire", "simFlood", "simNrbc"]);
  });
});

describe("visibilité", () => {
  it("les restrictions de rôle ne citent que des rôles existants", () => {
    for (const it of NAV_ITEMS) for (const r of it.roles ?? []) expect(ROLES).toContain(r);
  });

  it("les écrans gardés par `nrbc:view` / `tracking:view` sont masqués aux responsables d'entité", () => {
    // Ces cinq rôles n'ont pas la permission côté API : leur montrer l'entrée
    // serait un cul-de-sac (403 puis liste vide).
    for (const key of ["chemlib", "trackers", "simNrbc"] as const) {
      const it = navItem(key)!;
      expect(it.roles, key).toBeDefined();
      for (const r of RESPONSABLES) expect(it.roles).not.toContain(r);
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

  it("chaque rôle garde ses sections, aucune n'est vide ; la Simulation se ferme aux deux rôles sans carte ni conduite", () => {
    // Responsables de morgue et de moyens : ni carte, ni rôle de conduite — aucun
    // simulateur ne leur est ouvert, l'accueil montre la section verrouillée.
    const sansSimulation: Role[] = ["resp_morgue", "resp_equipment"];
    for (const role of ROLES) {
      for (const section of SECTIONS) {
        const attendue = !(section.key === "simulation" && sansSimulation.includes(role));
        expect(areaVisible(section, ctx(role)), `${role} / ${section.key}`).toBe(attendue);
        expect(visibleGroups(section, ctx(role)).every((g) => g.items.length > 0)).toBe(true);
      }
    }
  });

  it("un rôle sans les incidents entre dans les Opérations par son premier écran ouvert", () => {
    // Le responsable d'abri n'a pas la mosaïque : la section s'ouvre sur la carte.
    const operations = areaDef("operations");
    expect(itemVisible(operations.home, ctx("resp_shelter"))).toBe(false);
    expect(areaEntryHref(operations, ctx("resp_shelter"))).toBe(HREF.map);
    expect(areaEntryHref(operations, ctx("opcom"))).toBe(HREF.mosaic);
  });

  it("un écran qui exige une permission de lecture suit celles du rôle, une fois connues", () => {
    const avec = (role: Role, permissions: NavContext["permissions"]): NavContext => ({ ...ctx(role), permissions });
    const sismo = navItem("seismic")!;
    const air = navItem("simAir")!;
    // Inconnues (pas encore lues) : l'écran reste, le serveur tranchera.
    expect(itemVisible(sismo, ctx("greencell"))).toBe(true);
    expect(itemVisible(sismo, avec("greencell", null))).toBe(true);
    // Connues : sans la permission, l'écran sort du menu.
    expect(itemVisible(sismo, avec("greencell", ["incidents:view", "map:view"]))).toBe(false);
    expect(itemVisible(sismo, avec("opcom", ["seismic:view"]))).toBe(true);
    expect(itemVisible(sismo, avec("superadmin", "*"))).toBe(true);
    expect(itemVisible(air, avec("resp_unit", ["map:view"]))).toBe(false);
    expect(itemVisible(air, avec("opcom", ["map:view", "aviation:view"]))).toBe(true);
  });

  it("un module coupé disparaît du menu, avec les écrans qui en dépendent", () => {
    const sansCarte = ctx("superadmin", { map: false });
    expect(itemVisible(navItem("map")!, sansCarte)).toBe(false);
    // Les simulateurs se jouent sur la carte : ils la suivent.
    for (const key of ["simNrbc", "simFire", "simFlood", "simAir"] as const) expect(itemVisible(navItem(key)!, sansCarte), key).toBe(false);
    expect(itemVisible(navItem("simulation")!, sansCarte)).toBe(true);
    // La mosaïque montre les incidents : elle suit leur interrupteur.
    expect(itemVisible(navItem("mosaic")!, ctx("superadmin", { incidents: false }))).toBe(false);
  });

  it("la matrice rôle → fonctionnalités ferme un écran à un rôle sans le fermer aux autres", () => {
    // Par défaut, la cellule orange n'a ni la répartition ni le triage.
    expect(itemVisible(navItem("dispatch")!, ctx("orangecell"))).toBe(false);
    expect(itemVisible(navItem("triage")!, ctx("orangecell"))).toBe(false);
    expect(itemVisible(navItem("dispatch")!, ctx("opcom"))).toBe(true);
    expect(itemVisible(navItem("hospitals")!, ctx("orangecell"))).toBe(true);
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
