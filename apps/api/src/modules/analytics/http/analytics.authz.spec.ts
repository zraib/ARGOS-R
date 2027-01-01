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
      expect(res.body).toMatchObject({ operations: expect.any(Number), recurring: expect.any(Array), months: expect.any(Array), steps: expect.any(Array), reviews: expect.any(Array) });
    }
    for (const role of ["resp_hospital", "resp_shelter", "resp_morgue"]) {
      await base().get("/api/analytics").set(await auth(role)).expect(403);
    }
  });

  it("les comptes sont ceux de la station, les opérations nommées celles que le compte voit", async () => {
    const admin = (await base().get("/api/analytics").set(await auth("admin")).expect(200)).body;
    // Un wali sans région ne voit aucune opération ; un chef de PC tactique non déployé non plus.
    for (const role of ["wali", "pct_chef"]) {
      const res = (await base().get("/api/analytics").set(await auth(role)).expect(200)).body;
      expect(res.operations).toBe(admin.operations);
      expect(res.reviews).toEqual([]);
      expect(JSON.stringify(res)).not.toContain(admin.reviews[0].title);
    }
    expect(admin.reviews.length).toBeGreaterThan(20);
    // Les pertes militaires n'entrent dans aucun bilan de cette vue (ADR 0050).
    expect(JSON.stringify(admin)).not.toMatch(/military/i);
  });

  it("une unité engagée qui accepte, part et arrive entre dans les délais", async () => {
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
    await base().post(`/api/missions/${id}/accept`).set(u2).send({}).expect(201);
    await base().post(`/api/missions/${id}/milestone`).set(u2).send({ key: "en_route" }).expect(201);
    await base().post(`/api/missions/${id}/milestone`).set(u2).send({ key: "on_site" }).expect(201);

    const apres = await lire();
    expect(apres.arrival.samples).toBe(avant.arrival.samples + 1);
    const casa = (x: typeof apres) => x.arrivalByRegion.find((r: { region: string }) => r.region === "Casablanca-Settat").samples;
    expect(casa(apres)).toBe(casa(avant) + 1);
  });

  it("un civil ne mesure que ses moyens", async () => {
    const samples = async (role: string) => (await base().get("/api/analytics").set(await auth(role)).expect(200)).body.arrival?.samples ?? 0;
    expect(await samples("pco_operations")).toBeLessThan(await samples("admin"));
  });
});
