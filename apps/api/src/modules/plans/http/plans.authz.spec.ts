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
  const inscrire = async (status?: string) =>
    (await base().post("/api/plans").set(await auth("opcom")).send({ ...contenu, ...(status ? { status } : {}) }).expect(201)).body.plans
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

  it("lecture : administration, stratégique, TACOM et OPCOM ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "strategic", "tacom", "opcom"]) {
      const res = await base().get("/api/plans").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.plans)).toBe(true);
    }
    for (const role of ["bluecell", "greencell", "resp_unit", "resp_hospital"]) {
      await base().get("/api/plans").set(await auth(role)).expect(403);
    }
  });

  it("le registre dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/plans").set(await auth("tacom"))).body).toMatchObject({ canCreate: false, canEdit: false, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("opcom"))).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: false });
    expect((await base().get("/api/plans").set(await auth("superadmin"))).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: true });
  });

  it("inscrire : OPCOM oui, les lecteurs non ; l'auteur est le compte, pas le corps", async () => {
    for (const role of ["admin", "strategic", "tacom"]) {
      await base().post("/api/plans").set(await auth(role)).send(contenu).expect(403);
    }
    const res = await base().post("/api/plans").set(await auth("opcom", "m.opcom-essai")).send(contenu).expect(201);
    const plan = res.body.plans.find((p: { name: string; status: string }) => p.name === contenu.name && p.status === "draft");
    expect(plan).toMatchObject({ ...contenu, status: "draft", triggered: null });
    expect(plan.id).toMatch(/^PL-\d{3,}$/);
    expect(plan.history[0]).toMatchObject({ kind: "created", by: "m.opcom-essai" });
    await base().post("/api/plans").set(await auth("opcom")).send({ ...contenu, by: "Gén. X" }).expect(400);
    await base().post("/api/plans").set(await auth("opcom")).send({ ...contenu, status: "expired" }).expect(400);
    await base().post("/api/plans").set(await auth("opcom")).send({ ...contenu, version: "  " }).expect(400);
  });

  it("contenu et cycle de vie : plans:update ; un plan en vigueur est figé", async () => {
    const id = await inscrire();
    await base().patch(`/api/plans/${id}`).set(await auth("tacom")).send({ ...contenu, version: "v1.1" }).expect(403);
    await base().patch(`/api/plans/${id}`).set(await auth("opcom")).send({ ...contenu, version: "v1.1" }).expect(200);
    await base().post(`/api/plans/${id}/status`).set(await auth("tacom")).send({ status: "review" }).expect(403);
    await base().post(`/api/plans/${id}/status`).set(await auth("opcom")).send({ status: "active" }).expect(409);
    await base().post(`/api/plans/${id}/status`).set(await auth("opcom")).send({ status: "review" }).expect(200);
    const res = await base().post(`/api/plans/${id}/status`).set(await auth("opcom")).send({ status: "active" }).expect(200);
    expect(res.body.plans.find((p: { id: string }) => p.id === id)).toMatchObject({ status: "active", version: "v1.1" });
    await base().patch(`/api/plans/${id}`).set(await auth("opcom")).send({ ...contenu, version: "v2" }).expect(409);
    await base().post(`/api/plans/${id}/status`).set(await auth("opcom")).send({ status: "fermé" }).expect(400);
    await base().post("/api/plans/PL-999999/status").set(await auth("opcom")).send({ status: "review" }).expect(404);
  });

  it("déclencher et lever : le plan en vigueur, et la main courante ORSEC l'inscrit", async () => {
    const brouillon = await inscrire();
    await base().post(`/api/plans/${brouillon}/activation`).set(await auth("opcom")).send({ active: true }).expect(409);
    const id = await inscrire("active");
    await base().post(`/api/plans/${id}/activation`).set(await auth("tacom")).send({ active: true }).expect(403);
    const on = await base().post(`/api/plans/${id}/activation`).set(await auth("opcom", "m.dos-essai")).send({ active: true }).expect(200);
    expect(on.body.plans.find((p: { id: string }) => p.id === id)).toMatchObject({ triggered: { by: "m.dos-essai" } });
    await base().post(`/api/plans/${id}/activation`).set(await auth("opcom")).send({ active: true }).expect(409);
    const orsec = await base().get("/api/orsec").set(await auth("tacom")).expect(200);
    expect(orsec.body.journal[0]).toMatchObject({ kind: "plan_activation", author: "m.dos-essai", text: `${id} · ${contenu.name}` });
    // Un plan déclenché ne change pas d'état et ne se retire pas.
    await base().post(`/api/plans/${id}/status`).set(await auth("opcom")).send({ status: "expired" }).expect(409);
    await base().delete(`/api/plans/${id}`).set(await auth("superadmin")).expect(409);
    await base().post(`/api/plans/${id}/activation`).set(await auth("opcom")).send({ active: false }).expect(200);
    expect((await base().get("/api/orsec").set(await auth("tacom"))).body.journal[0]).toMatchObject({ kind: "plan_stand_down" });
    await base().post(`/api/plans/${id}/activation`).set(await auth("opcom")).send({ active: "oui" }).expect(400);
  });

  it("retirer un plan : le Super Administrateur seul", async () => {
    const id = await inscrire();
    for (const role of ["opcom", "admin", "tacom"]) {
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
