// ============================================================================
// IRIS — analytique via HTTP : qui la lit, et d'où viennent les délais
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

describe("Analytique — droits et délais mesurés via HTTP", () => {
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
    await base().get("/api/analytics").expect(401);
  });

  it("lecture : les rôles qui tiennent analytics:view ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "strategic", "wali", "pco_operations", "pct_chef", "pct_operations", "pct_logistique", "resp_unit"]) {
      const res = await base().get("/api/analytics").set(await auth(role)).expect(200);
      expect(res.body).toMatchObject({ windowDays: 30, kpis: expect.any(Object), samples: expect.any(Object), incidentTrend: expect.any(Array) });
    }
    for (const role of ["resp_hospital", "resp_shelter", "resp_morgue"]) {
      await base().get("/api/analytics").set(await auth(role)).expect(403);
    }
  });

  it("le catalogue ne porte plus l'analytique", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(res.body).not.toHaveProperty("analytics");
  });

  it("une unité engagée qui accepte, part et arrive donne l'alerte → sur site", async () => {
    const lire = async () => (await base().get("/api/analytics").set(await auth("admin")).expect(200)).body;
    const avant = await lire();
    const coia = await auth("coia", "a.berrami");
    // Compte du seed affecté à l'unité U2.
    const u2 = await auth("resp_unit", "s.bennani");
    const issued = await base()
      .post("/api/missions")
      .set(coia)
      .send({ incidentId: "INC-2613", label: "1er GI — renfort sur zone", to: { role: "resp_unit", entity: "U2" }, payload: { kind: "order", unitId: "U2" } })
      .expect(201);
    const id = issued.body.id as string;
    const accepted = await base().post(`/api/missions/${id}/accept`).set(u2).send({}).expect(201);
    expect(Date.parse(accepted.body.acceptedAt)).not.toBeNaN();
    await base().post(`/api/missions/${id}/milestone`).set(u2).send({ key: "en_route" }).expect(201);
    await base().post(`/api/missions/${id}/milestone`).set(u2).send({ key: "on_site" }).expect(201);

    const apres = await lire();
    expect(apres.samples.avgResponse).toBe(avant.samples.avgResponse + 1);
    expect(apres.kpis.avgResponse).toEqual(expect.any(Number));
    expect(apres.responseTimes.map((b: { key: string }) => b.key)).toEqual(expect.arrayContaining(["alert_accept", "accept_depart", "depart_onsite"]));
  });

  it("les issues du triage se lisent sur les fiches de démonstration", async () => {
    const res = await base().get("/api/analytics").set(await auth("strategic")).expect(200);
    const total = (res.body.triageOutcomes as { value: number }[]).reduce((s, b) => s + b.value, 0);
    const triage = await base().get("/api/triage").set(await auth("admin")).expect(200);
    expect(total).toBe(triage.body.victims.length);
  });
});
