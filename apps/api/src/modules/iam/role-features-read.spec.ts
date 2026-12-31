import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { MODULE_FEATURES, ROLES, defaultRoleFeatures, type Role } from "@/shared/permissions";

// ============================================================================
// Matrice rôle → fonctionnalités — qui la lit, qui la règle.
//
// C'est elle qui dit à chaque poste quels modules son rôle voit : un réglage
// de l'administrateur ne vaut que s'il parvient à la session qu'il concerne.
// La lecture est donc ouverte à tout compte connecté ; l'écriture reste gardée
// par `users:update`, et le reste de la gestion des comptes par `users:view`.
// ============================================================================

describe("Matrice rôle → fonctionnalités — lecture par tous, écriture réservée", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const token = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  type Matrice = Record<string, Record<string, boolean>>;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session, la matrice n'est pas servie (401)", async () => {
    await base().get("/api/iam/role-features").expect(401);
  });

  it("chaque rôle lit la matrice entière (200) — telle que le serveur la tient", async () => {
    for (const role of ROLES) {
      const res = await base().get("/api/iam/role-features").set(auth(await token(`lecteur.${role}`, role))).expect(200);
      expect(res.body).toEqual(defaultRoleFeatures());
    }
  });

  it("la matrice porte une ligne par rôle et une case par fonctionnalité", async () => {
    const matrice = (await base().get("/api/iam/role-features").set(auth(await token("w.casa", "wali"))).expect(200)).body as Matrice;
    expect(Object.keys(matrice).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) expect(Object.keys(matrice[role]).sort()).toEqual([...MODULE_FEATURES].sort());
  });

  it("un réglage du Super Administrateur parvient à la session du rôle concerné", async () => {
    const su = await token("m.zraib", "superadmin");
    const wali = await token("w.casa", "wali");
    const lire = async () => ((await base().get("/api/iam/role-features").set(auth(wali)).expect(200)).body as Matrice).wali.analytics;

    expect(await lire()).toBe(true);
    await base().patch("/api/iam/role-features/wali").set(auth(su)).send({ feature: "analytics", enabled: false }).expect(200);
    expect(await lire()).toBe(false);
    await base().patch("/api/iam/role-features/wali").set(auth(su)).send({ feature: "analytics", enabled: true }).expect(200);
    expect(await lire()).toBe(true);
  });

  it("l'écriture reste réservée à `users:update` : tous les autres rôles reçoivent 403", async () => {
    for (const role of ROLES.filter((r) => r !== "superadmin" && r !== "admin")) {
      const t = await token(`ecrivain.${role}`, role);
      await base().patch("/api/iam/role-features/wali").set(auth(t)).send({ feature: "analytics", enabled: false }).expect(403);
    }
    const matrice = (await base().get("/api/iam/role-features").set(auth(await token("w.casa", "wali"))).expect(200)).body as Matrice;
    expect(matrice.wali.analytics).toBe(true);
  });

  it("ouvrir la matrice n'ouvre pas la gestion des comptes : registre, rôles et permissions restent à `users:view`", async () => {
    const wali = await token("w.casa", "wali");
    for (const route of ["/api/iam/users", "/api/iam/roles", "/api/iam/permissions"]) {
      await base().get(route).set(auth(wali)).expect(403);
    }
  });

  it("une fonctionnalité inconnue du serveur est refusée (400) — dont les noms d'écran du poste", async () => {
    const su = await token("m.zraib", "superadmin");
    // `hospitals` et `equip` sont les noms des écrans ; le serveur connaît
    // `hospinet` et `equipment`. La correspondance se fait dans le client web.
    for (const feature of ["hospitals", "equip", "inconnue"]) {
      await base().patch("/api/iam/role-features/wali").set(auth(su)).send({ feature, enabled: true }).expect(400);
    }
    for (const feature of ["hospinet", "equipment"]) {
      await base().patch("/api/iam/role-features/wali").set(auth(su)).send({ feature, enabled: true }).expect(200);
    }
    const defauts = defaultRoleFeatures().wali;
    for (const feature of ["hospinet", "equipment"]) {
      await base().patch("/api/iam/role-features/wali").set(auth(su)).send({ feature, enabled: defauts[feature] }).expect(200);
    }
  });
});

// Le poste garde une copie du réglage par défaut : c'est ce qu'il montre avant
// la première réponse, et la référence de l'écran « Rôles & fonctionnalités »
// (écarts, réinitialisation). Les deux paquets ne s'importent pas : la même
// table est figée ici et dans apps/web/src/lib/__tests__/role-features.test.ts.
// La changer d'un côté sans l'autre ferait apparaître des écarts fantômes.
describe("Matrice rôle → fonctionnalités — réglage par défaut des modules du poste", () => {
  /** Les dix-neuf modules que l'écran pilote, sous leur nom d'API, dans l'ordre de ses colonnes. */
  const MODULES_DU_POSTE = [
    "dashboard", "incidents", "map", "dispatch", "triage",
    "equipment", "units", "personnel", "workorders",
    "hospinet", "ics", "damage", "shelters",
    "orsec", "plans", "comms", "reports", "analytics", "assistant",
  ];

  const OUVERTS_PAR_DEFAUT: Record<Role, string[]> = {
    superadmin: MODULES_DU_POSTE,
    admin: MODULES_DU_POSTE,
    coia: ["dashboard", "incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    strategic: ["dashboard", "incidents", "map", "dispatch", "units", "hospinet", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    place_arme: ["incidents", "map", "dispatch", "equipment", "units", "hospinet", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    far_chef: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "workorders", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    far_planification: ["incidents", "map", "equipment", "units", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    far_operations: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    far_logistique: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "workorders", "hospinet", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pct_chef: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "workorders", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pct_securite: ["incidents", "map", "dispatch", "equipment", "units", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pct_operations: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pct_logistique: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "workorders", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    interieur: ["incidents", "map", "units", "hospinet", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    wali: ["incidents", "map", "dispatch", "equipment", "units", "personnel", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pco_secretariat: ["incidents", "map", "dispatch", "units", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pco_operations: ["incidents", "map", "dispatch", "triage", "equipment", "units", "personnel", "hospinet", "ics", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pco_logistique: ["incidents", "map", "dispatch", "equipment", "units", "workorders", "hospinet", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pco_technique: ["incidents", "map", "units", "hospinet", "damage", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    pco_communication: ["incidents", "map", "units", "hospinet", "shelters", "orsec", "plans", "comms", "reports", "analytics", "assistant"],
    resp_hospital: ["incidents", "map", "triage", "hospinet", "comms", "assistant"],
    resp_field_hospital: ["incidents", "map", "triage", "hospinet", "comms", "assistant"],
    resp_shelter: ["incidents", "map", "shelters", "comms", "assistant"],
    resp_morgue: ["incidents", "map", "triage", "comms", "assistant"],
    resp_mobile_morgue: ["incidents", "map", "triage", "comms", "assistant"],
    resp_unit: ["incidents", "map", "equipment", "units", "personnel", "workorders", "damage", "comms", "analytics", "assistant"],
    resp_equipment: ["incidents", "equipment", "workorders", "comms", "assistant"],
  };

  it("les dix-neuf modules du poste sont des fonctionnalités de la matrice", () => {
    expect(MODULES_DU_POSTE).toHaveLength(19);
    for (const f of MODULES_DU_POSTE) expect(MODULE_FEATURES).toContain(f);
  });

  it("chaque rôle ouvre par défaut les modules que le poste recopie, et eux seuls", () => {
    const defauts = defaultRoleFeatures();
    for (const role of ROLES) {
      expect([role, MODULES_DU_POSTE.filter((f) => defauts[role][f])]).toEqual([role, OUVERTS_PAR_DEFAUT[role]]);
    }
  });
});
