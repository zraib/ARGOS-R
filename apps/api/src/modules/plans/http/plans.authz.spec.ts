// ============================================================================
// IRIS — registre des plans via HTTP : qui lit, qui inscrit, qui déclenche
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

describe("Plans — droits et gestes via HTTP", () => {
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
  const contenu = { name: "Plan Inondation — Oued Tensift", type: "Risque", zone: "Marrakech-Safi", version: "v1.0" };
  // Les plans sont ceux du dispositif militaire : la planification du PC FAR et la
  // Cellule technique les rédigent, le COIA et le chef du PC FAR les mettent en vigueur.
  const inscrire = async (status?: string) =>
    (await base().post("/api/plans").set(await auth(status ? "superadmin" : "far_planification")).send({ ...contenu, ...(status ? { status } : {}) }).expect(201)).body.plans
      .map((p: { id: string }) => p.id)
      .sort()
      .at(-1) as string;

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
    await base().get("/api/plans").expect(401);
    await base().post("/api/plans").send(contenu).expect(401);
  });

  it("lecture : les autorités et toutes les cellules ; les responsables d'entité reçoivent 403", async () => {
    for (const role of ["admin", "coia", "strategic", "interieur", "wali", "pct_chef", "pco_operations", "pct_logistique"]) {
      const res = await base().get("/api/plans").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.plans)).toBe(true);
    }
    for (const role of ["resp_shelter", "resp_morgue", "resp_unit", "resp_hospital"]) {
      await base().get("/api/plans").set(await auth(role)).expect(403);
    }
  });

  it("le registre dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/plans").set(await auth("far_logistique"))).body).toMatchObject({ canCreate: false, canEdit: false, canEnforce: false, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("pct_chef"))).body).toMatchObject({ canCreate: false, canEdit: true, canEnforce: true, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("pco_technique"))).body).toMatchObject({ canCreate: true, canEdit: true, canCommand: false, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("coia"))).body).toMatchObject({ canCreate: false, canEdit: true, canCommand: true, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("far_planification"))).body).toMatchObject({ canCreate: true, canEdit: true, canCommand: false, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("wali"))).body).toMatchObject({ canCreate: false, canEdit: true, canEnforce: true, canCommand: true, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("superadmin"))).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: true });
  });

  it("inscrire : la planification du PC FAR oui, les lecteurs non ; l'auteur est le compte, pas le corps", async () => {
    for (const role of ["admin", "strategic", "coia", "far_chef", "pct_chef", "wali"]) {
      await base().post("/api/plans").set(await auth(role)).send(contenu).expect(403);
    }
    const res = await base().post("/api/plans").set(await auth("far_planification", "d.essai")).send(contenu).expect(201);
    const plan = res.body.plans.find((p: { name: string; status: string }) => p.name === contenu.name && p.status === "draft");
    expect(plan).toMatchObject({ ...contenu, status: "draft", triggered: null });
    expect(plan.id).toMatch(/^PL-\d{3,}$/);
    expect(plan.history[0]).toMatchObject({ kind: "created", by: "d.essai" });
    await base().post("/api/plans").set(await auth("far_planification")).send({ ...contenu, by: "Gén. X" }).expect(400);
    await base().post("/api/plans").set(await auth("far_planification")).send({ ...contenu, status: "expired" }).expect(400);
    await base().post("/api/plans").set(await auth("far_planification")).send({ ...contenu, version: "  " }).expect(400);
  });

  it("contenu : ceux qui rédigent ; état : plans:update ; un plan en vigueur est figé", async () => {
    const id = await inscrire();
    await base().patch(`/api/plans/${id}`).set(await auth("pct_chef")).send({ ...contenu, version: "v1.1" }).expect(403);
    await base().patch(`/api/plans/${id}`).set(await auth("coia")).send({ ...contenu, version: "v1.1" }).expect(403);
    await base().patch(`/api/plans/${id}`).set(await auth("far_planification")).send({ ...contenu, version: "v1.1" }).expect(200);
    await base().post(`/api/plans/${id}/status`).set(await auth("far_logistique")).send({ status: "review" }).expect(403);
    await base().post(`/api/plans/${id}/status`).set(await auth("coia")).send({ status: "active" }).expect(409);
    await base().post(`/api/plans/${id}/status`).set(await auth("coia")).send({ status: "review" }).expect(200);
    const res = await base().post(`/api/plans/${id}/status`).set(await auth("coia")).send({ status: "active" }).expect(200);
    expect(res.body.plans.find((p: { id: string }) => p.id === id)).toMatchObject({ status: "active", version: "v1.1" });
    await base().patch(`/api/plans/${id}`).set(await auth("far_planification")).send({ ...contenu, version: "v2" }).expect(409);
    await base().post(`/api/plans/${id}/status`).set(await auth("coia")).send({ status: "fermé" }).expect(400);
    await base().post("/api/plans/PL-999999/status").set(await auth("coia")).send({ status: "review" }).expect(404);
  });

  it("la Cellule technique rédige et soumet ; mettre en vigueur et en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général", async () => {
    const technique = await auth("pco_technique");
    await base().post("/api/plans").set(technique).send({ ...contenu, name: "Essai — direct en vigueur", status: "active" }).expect(403);
    const plans = (await base().post("/api/plans").set(technique).send({ ...contenu, name: "Essai — Cellule technique" }).expect(201)).body.plans as { id: string; name: string }[];
    const id = plans.find((p) => p.name === "Essai — Cellule technique")!.id;
    await base().post(`/api/plans/${id}/status`).set(technique).send({ status: "review" }).expect(200);
    await base().post(`/api/plans/${id}/status`).set(technique).send({ status: "active" }).expect(403);
    await base().post(`/api/plans/${id}/status`).set(await auth("far_operations")).send({ status: "active" }).expect(403);
    await base().post(`/api/plans/${id}/status`).set(await auth("wali")).send({ status: "active" }).expect(200);
    await base().post(`/api/plans/${id}/status`).set(technique).send({ status: "expired" }).expect(403);
    await base().post(`/api/plans/${id}/activation`).set(technique).send({ active: true }).expect(403);
    await base().post(`/api/plans/${id}/activation`).set(await auth("wali")).send({ active: true }).expect(200);
    await base().post(`/api/plans/${id}/activation`).set(await auth("wali")).send({ active: false }).expect(200);
  });

  it("déclencher et lever : le plan en vigueur, et la main courante ORSEC l'inscrit", async () => {
    const brouillon = await inscrire();
    await base().post(`/api/plans/${brouillon}/activation`).set(await auth("wali")).send({ active: true }).expect(409);
    const id = await inscrire("active");
    await base().post(`/api/plans/${id}/activation`).set(await auth("pct_chef")).send({ active: true }).expect(403);
    await base().post(`/api/plans/${id}/activation`).set(await auth("pco_secretariat")).send({ active: true }).expect(403);
    const on = await base().post(`/api/plans/${id}/activation`).set(await auth("wali", "m.dos-essai")).send({ active: true }).expect(200);
    expect(on.body.plans.find((p: { id: string }) => p.id === id)).toMatchObject({ triggered: { by: "m.dos-essai" } });
    await base().post(`/api/plans/${id}/activation`).set(await auth("wali")).send({ active: true }).expect(409);
    const orsec = await base().get("/api/orsec").set(await auth("pct_chef")).expect(200);
    expect(orsec.body.journal[0]).toMatchObject({ kind: "plan_activation", author: "m.dos-essai", text: `${id} · ${contenu.name}` });
    // Un plan déclenché ne change pas d'état et ne se retire pas.
    await base().post(`/api/plans/${id}/status`).set(await auth("coia")).send({ status: "expired" }).expect(409);
    await base().delete(`/api/plans/${id}`).set(await auth("superadmin")).expect(409);
    await base().post(`/api/plans/${id}/activation`).set(await auth("wali")).send({ active: false }).expect(200);
    expect((await base().get("/api/orsec").set(await auth("pct_chef"))).body.journal[0]).toMatchObject({ kind: "plan_stand_down" });
    await base().post(`/api/plans/${id}/activation`).set(await auth("wali")).send({ active: "oui" }).expect(400);
  });

  it("retirer un plan : le Super Administrateur seul", async () => {
    const id = await inscrire();
    for (const role of ["far_planification", "coia", "admin", "pct_chef"]) {
      await base().delete(`/api/plans/${id}`).set(await auth(role)).expect(403);
    }
    const res = await base().delete(`/api/plans/${id}`).set(await auth("superadmin")).expect(200);
    expect(res.body.plans.some((p: { id: string }) => p.id === id)).toBe(false);
    await base().delete(`/api/plans/${id}`).set(await auth("superadmin")).expect(404);
  });

  it("le catalogue ne porte plus de plans", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(res.body).not.toHaveProperty("plans");
  });
});
