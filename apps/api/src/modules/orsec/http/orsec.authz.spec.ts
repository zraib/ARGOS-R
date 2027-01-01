// ============================================================================
// IRIS — tableau ORSEC via HTTP : droits de chaque geste, auteur, erreurs
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

describe("ORSEC — droits et gestes via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const auth = async (role: string, username = `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };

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

  it("sans session : 401", async () => {
    await base().get("/api/orsec").expect(401);
    await base().post("/api/orsec/decisions").send({ text: "Décision." }).expect(401);
  });

  it("lecture : les rôles qui ont le module ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "strategic", "wali", "place_arme", "pco_secretariat", "pco_communication", "pct_chef", "pct_securite", "far_logistique"]) {
      const res = await base().get("/api/orsec").set(await auth(role)).expect(200);
      expect(res.body).toHaveProperty("journal");
    }
    for (const role of ["resp_unit", "resp_field_hospital", "resp_hospital"]) {
      await base().get("/api/orsec").set(await auth(role)).expect(403);
    }
  });

  it("le tableau dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/orsec").set(await auth("strategic"))).body).toMatchObject({ canRecord: true, canManage: true, canOrganise: true });
    expect((await base().get("/api/orsec").set(await auth("place_arme"))).body).toMatchObject({ canRecord: false, canManage: false, canOrganise: false });
    expect((await base().get("/api/orsec").set(await auth("pct_chef"))).body).toMatchObject({ canRecord: true, canManage: false });
    expect((await base().get("/api/orsec").set(await auth("wali"))).body).toMatchObject({ canRecord: true, canManage: true, canOrganise: true });
    // Le Secrétariat Général et le chef du PC FAR tiennent les listes, sans déclencher le plan.
    for (const role of ["pco_secretariat", "far_chef"]) {
      expect((await base().get("/api/orsec").set(await auth(role))).body).toMatchObject({ canRecord: true, canManage: false, canOrganise: true });
    }
  });

  it("consigner une décision : pco_operations oui, lecture seule non ; l'auteur est le compte, pas le corps", async () => {
    await base().post("/api/orsec/decisions").set(await auth("place_arme")).send({ text: "Décision interdite." }).expect(403);
    const res = await base()
      .post("/api/orsec/decisions")
      .set(await auth("pco_operations", "m.pco_operations-essai"))
      .send({ text: "Réquisition des engins du génie pour l'axe RP2010." })
      .expect(201);
    expect(res.body.journal[0]).toMatchObject({ kind: "decision", author: "m.pco_operations-essai", text: "Réquisition des engins du génie pour l'axe RP2010." });
    // Un champ de plus (auteur revendiqué) est refusé par la validation.
    await base().post("/api/orsec/decisions").set(await auth("pco_operations")).send({ text: "Décision.", author: "Gén. X" }).expect(400);
    await base().post("/api/orsec/decisions").set(await auth("pco_operations")).send({ text: "ok" }).expect(400);
    // Ajout seul : aucune route ne modifie ni n'efface une entrée, même pour le Super Administrateur.
    const id = res.body.journal[0].id as string;
    await base().patch(`/api/orsec/decisions/${id}`).set(await auth("superadmin")).send({ text: "Réécrite." }).expect(404);
    await base().delete(`/api/orsec/decisions/${id}`).set(await auth("superadmin")).expect(404);
  });

  it("déclencher et lever le plan : orsec:update ; un état déjà atteint rend 409", async () => {
    for (const role of ["far_chef", "pct_chef", "pco_secretariat", "pco_operations"]) {
      await base().post("/api/orsec/activation").set(await auth(role)).send({ active: false }).expect(403);
    }
    const now = (await base().get("/api/orsec").set(await auth("pct_chef"))).body.activation.active as boolean;
    const res = await base().post("/api/orsec/activation").set(await auth("wali")).send({ active: !now }).expect(200);
    expect(res.body.activation.active).toBe(!now);
    expect(res.body.journal[0].kind).toBe(now ? "stand_down" : "activation");
    await base().post("/api/orsec/activation").set(await auth("wali")).send({ active: !now }).expect(409);
  });

  it("organigramme et permanence : listes complètes, validées", async () => {
    const res = await base()
      .put("/api/orsec/organisation")
      .set(await auth("pco_secretariat"))
      .send({ posts: [{ role: "Directeur des opérations de secours", name: "Gén. A" }] })
      .expect(200);
    expect(res.body.organisation).toEqual([{ id: expect.stringMatching(/^O-\d+$/), role: "Directeur des opérations de secours", name: "Gén. A" }]);
    const chaine = await base().put("/api/orsec/organisation").set(await auth("far_chef")).send({ posts: [{ role: "Chef du PC FAR", name: "Col. B", echelon: "far" }] }).expect(200);
    expect(chaine.body.organisation[0]).toMatchObject({ echelon: "far" });
    await base().put("/api/orsec/organisation").set(await auth("far_chef")).send({ posts: [{ role: "Chef", name: "Col. B", echelon: "opcom" }] }).expect(400);
    await base().put("/api/orsec/duty").set(await auth("pco_secretariat")).send({ posts: [{ role: "", name: "x" }] }).expect(400);
    await base().put("/api/orsec/duty").set(await auth("pco_operations")).send({ posts: [] }).expect(403);
    expect((await base().put("/api/orsec/duty").set(await auth("pco_secretariat")).send({ posts: [] }).expect(200)).body.duty).toEqual([]);
  });

  it("le catalogue ne porte plus de tableau ORSEC", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(res.body).not.toHaveProperty("orsec");
  });
});
