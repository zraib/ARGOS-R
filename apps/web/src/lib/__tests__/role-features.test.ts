import { describe, expect, it } from "vitest";
import type { ModuleFeature } from "@/lib/api-client";
import {
  API_FEATURE_OF,
  DEFAULT_ROLE_FEATURES,
  MODULE_FEATURES,
  defaultRoleFeatures,
  toApiFeature,
  toWebFeatureSet,
  toWebRoleFeatures,
  type WebFeature,
} from "@/lib/data/users";
import { ROLES, type Role } from "@/lib/roles";

// ============================================================================
// Matrice rôle → fonctionnalités — les deux vocabulaires et la table par défaut.
//
// Le poste nomme un module par la clé de son écran, le serveur par la
// fonctionnalité de sa matrice des permissions. La traduction se fait à la
// frontière du client d'API, avec la table `API_FEATURE_OF` ; ces tests la
// vérifient sur les DEUX listes, entière de chaque côté. Les deux paquets ne
// s'importent pas : la liste du serveur et sa table par défaut sont recopiées
// ici, et le contrat généré (`ModuleFeature`) tient la liste à jour.
// ============================================================================

/** Les fonctionnalités que connaît le serveur (`MODULE_FEATURES` de l'API). */
const API_FEATURES = [
  "dashboard", "dash_incident", "dash_hospital", "dash_shelter", "dash_morgue", "dash_unit",
  "map", "incidents", "subincidents", "victims", "hospinet", "shelters", "morgue", "units",
  "equipment", "teams", "comms", "reports", "analytics", "assistant", "users", "settings",
  "dispatch", "unit_assignments", "assignments", "field_deployment", "morgue_deployment", "identities", "relatives", "releases", "tracings", "sketches", "logbook", "triage", "ics", "damage", "orsec", "orsec_roster", "plans", "personnel", "workorders",
  "seismic", "audit", "aviation", "nrbc", "signals", "command", "closure", "alert_level", "flash", "exercises", "missions", "tracking", "map_edit", "scenarios",
] as const satisfies readonly ModuleFeature[];

// La vérification des types refuse cette ligne dès que le contrat connaît une
// fonctionnalité absente de la liste ci-dessus.
const LISTE_COMPLETE: Exclude<ModuleFeature, (typeof API_FEATURES)[number]> extends never ? true : false = true;

/** Fonctionnalités du serveur sans module dans la matrice du poste. */
const SANS_MODULE: ModuleFeature[] = [
  "dash_incident", "dash_hospital", "dash_shelter", "dash_morgue", "dash_unit",
  "subincidents", "victims", "morgue", "teams", "users", "settings", "unit_assignments", "assignments",
  "field_deployment", "morgue_deployment", "identities", "relatives", "releases", "tracings", "sketches", "logbook",
  "seismic", "audit", "aviation", "nrbc", "missions", "tracking", "map_edit",
  "signals", "command", "closure", "alert_level", "flash", "exercises", "orsec_roster", "scenarios",
];

/**
 * Modules ouverts par défaut à chaque rôle — ce que rend `defaultRoleFeatures()`
 * côté API (droit `view` de la matrice des permissions), avec les clés du poste.
 */
const OUVERTS_PAR_DEFAUT: Record<Role, WebFeature[]> = {
  superadmin: ["dashboard", "incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  admin: ["dashboard", "incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  coia: ["dashboard", "incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  strategic: ["dashboard", "incidents", "map", "dispatch", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  place_arme: ["incidents", "map", "dispatch", "equip", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  far_chef: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  far_planification: ["incidents", "map", "equip", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  far_operations: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  far_logistique: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pct_chef: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pct_securite: ["incidents", "map", "dispatch", "equip", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pct_operations: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pct_logistique: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "workorders", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  interieur: ["incidents", "map", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  wali: ["incidents", "map", "dispatch", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pco_secretariat: ["incidents", "map", "dispatch", "units", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pco_operations: ["incidents", "map", "dispatch", "triage", "equip", "units", "personnel", "hospitals", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pco_logistique: ["incidents", "map", "dispatch", "equip", "units", "workorders", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pco_technique: ["incidents", "map", "units", "hospitals", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  pco_communication: ["incidents", "map", "units", "hospitals", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
  resp_hospital: ["incidents", "map", "triage", "hospitals", "comms", "assistant"],
  resp_field_hospital: ["incidents", "map", "triage", "hospitals", "comms", "assistant"],
  resp_shelter: ["incidents", "map", "shelters", "comms", "assistant"],
  resp_morgue: ["incidents", "map", "triage", "comms", "assistant"],
  resp_mobile_morgue: ["incidents", "map", "triage", "comms", "assistant"],
  resp_unit: ["incidents", "map", "equip", "units", "personnel", "workorders", "damage", "comms", "analytics", "assistant"],
  resp_equipment: ["incidents", "equip", "workorders", "comms", "assistant"],
};

describe("correspondance des noms — liste du poste", () => {
  it("la liste du serveur recopiée ici est celle du contrat", () => {
    expect(LISTE_COMPLETE).toBe(true);
    expect(new Set(API_FEATURES).size).toBe(API_FEATURES.length);
  });

  it("chaque module du poste a un nom côté serveur, et la table ne nomme rien d'autre", () => {
    expect(Object.keys(API_FEATURE_OF).sort()).toEqual([...MODULE_FEATURES].sort());
    expect(new Set(MODULE_FEATURES).size).toBe(MODULE_FEATURES.length);
  });

  it("chaque module du poste est envoyé sous un nom que le serveur connaît", () => {
    for (const k of MODULE_FEATURES) expect(API_FEATURES, k).toContain(toApiFeature(k));
  });

  it("deux noms diffèrent — `equip` et `hospitals` — les dix-sept autres sont identiques", () => {
    expect(toApiFeature("equip")).toBe("equipment");
    expect(toApiFeature("hospitals")).toBe("hospinet");
    const autres = MODULE_FEATURES.filter((k) => k !== "equip" && k !== "hospitals");
    expect(autres).toHaveLength(17);
    for (const k of autres) expect(toApiFeature(k), k).toBe(k);
  });

  it("deux modules du poste ne visent jamais la même fonctionnalité du serveur", () => {
    const noms = MODULE_FEATURES.map((k) => toApiFeature(k));
    expect(new Set(noms).size).toBe(noms.length);
  });
});

describe("correspondance des noms — liste du serveur", () => {
  it("un nom du serveur passe tel quel : la traduction ne le détourne pas", () => {
    for (const f of API_FEATURES) expect(toApiFeature(f), f).toBe(f);
  });

  it("chaque fonctionnalité du serveur a un module du poste, ou figure parmi celles qui n'en ont pas", () => {
    const avecModule = MODULE_FEATURES.map((k) => toApiFeature(k));
    for (const f of API_FEATURES) {
      expect(avecModule.includes(f) !== SANS_MODULE.includes(f), f).toBe(true);
    }
    expect(avecModule.length + SANS_MODULE.length).toBe(API_FEATURES.length);
  });
});

describe("matrice du serveur → matrice du poste", () => {
  /** Une matrice comme le serveur la rend : tous les rôles, toutes ses fonctionnalités. */
  const matriceServeur = (valeur: (role: Role, feature: ModuleFeature) => boolean) =>
    Object.fromEntries(ROLES.map((r) => [r, Object.fromEntries(API_FEATURES.map((f) => [f, valeur(r, f)]))])) as Record<Role, Record<string, boolean>>;

  it("rend une ligne par rôle et une case par module du poste, sous les clés du poste", () => {
    const web = toWebRoleFeatures(matriceServeur(() => true));
    expect(Object.keys(web).sort()).toEqual([...ROLES].sort());
    for (const r of ROLES) expect(Object.keys(web[r]).sort(), r).toEqual([...MODULE_FEATURES].sort());
  });

  it("chaque case du poste suit la case du serveur qui lui correspond, et elle seule", () => {
    for (const k of MODULE_FEATURES) {
      const seule = toWebRoleFeatures(matriceServeur((_r, f) => f === toApiFeature(k)));
      for (const r of ROLES) {
        expect(MODULE_FEATURES.filter((x) => seule[r][x]), `${r} / ${k}`).toEqual([k]);
      }
    }
  });

  it("Hospinet et Moyens fermés par le serveur le sont sous `hospitals` et `equip`", () => {
    const web = toWebRoleFeatures(matriceServeur((r, f) => !(r === "wali" && (f === "hospinet" || f === "equipment"))));
    expect(web.wali.hospitals).toBe(false);
    expect(web.wali.equip).toBe(false);
    expect(web.pco_operations.hospitals).toBe(true);
    expect(web.wali).not.toHaveProperty("hospinet");
    expect(web.wali).not.toHaveProperty("equipment");
  });

  it("une ligne ou une case que le serveur ne donne pas prend sa valeur par défaut", () => {
    const web = toWebRoleFeatures({ wali: { analytics: false } });
    expect(web.wali.analytics).toBe(false);
    expect({ ...web.wali, analytics: true }).toEqual(DEFAULT_ROLE_FEATURES.wali);
    expect(web.pct_operations).toEqual(DEFAULT_ROLE_FEATURES.pct_operations);
    expect(toWebFeatureSet("resp_equipment", undefined)).toEqual(DEFAULT_ROLE_FEATURES.resp_equipment);
  });
});

describe("réglage par défaut", () => {
  it("la table du poste est celle du serveur, rôle par rôle et module par module", () => {
    expect(Object.keys(DEFAULT_ROLE_FEATURES).sort()).toEqual([...ROLES].sort());
    for (const r of ROLES) {
      const attendu = Object.fromEntries(MODULE_FEATURES.map((k) => [k, OUVERTS_PAR_DEFAUT[r].includes(k)]));
      expect(DEFAULT_ROLE_FEATURES[r], r).toEqual(attendu);
    }
  });

  it("la matrice par défaut du serveur, traduite, redonne la table du poste", () => {
    // Le serveur rend ses défauts sous ses propres noms ; ils doivent revenir
    // identiques — aucun écart « différent du réglage par défaut » à l'écran.
    const serveur = Object.fromEntries(
      ROLES.map((r) => [r, Object.fromEntries(MODULE_FEATURES.map((k) => [toApiFeature(k), OUVERTS_PAR_DEFAUT[r].includes(k)]))]),
    ) as Record<Role, Record<string, boolean>>;
    expect(toWebRoleFeatures(serveur)).toEqual(DEFAULT_ROLE_FEATURES);
  });

  it("defaultRoleFeatures rend une copie : la modifier ne touche pas la table", () => {
    const copie = defaultRoleFeatures();
    expect(copie).toEqual(DEFAULT_ROLE_FEATURES);
    copie.wali.analytics = !copie.wali.analytics;
    expect(copie.wali.analytics).not.toBe(DEFAULT_ROLE_FEATURES.wali.analytics);
  });
});
