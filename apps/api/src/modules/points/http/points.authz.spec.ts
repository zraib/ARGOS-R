// ============================================================================
// IRIS — rendre compte via HTTP : à qui arrive un compte rendu, qui écrit une
// synthèse ou un point de situation, qui les lit (ADR 0047)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

const SEISME = "INC-2616";

describe("Comptes rendus et points d'opération via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (role: string, username = `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const cloche = (matricule: string, kind: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === kind);
  const board = async (role: string, who: string) =>
    (await base().get("/api/points").set(await as(role, who)).expect(200)).body as { points: { id: string; incidentId: string; audience: string; situation: string; figures: Record<string, number> }[]; writesFor: string[] };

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

  it("un responsable militaire rend compte : le PC tactique et le PC FAR le reçoivent, pas les autorités civiles", async () => {
    const res = await base().post("/api/sitreps").set(await as("resp_unit", "s.bennani")).send({ entityKind: "unit", entityId: "U2", state: "strained", needs: "Carburant pour six engins" }).expect(201);
    expect(res.body.incidentIds).toEqual(expect.arrayContaining([SEISME]));
    // Tendue : la cellule logistique de chaque PC est prévenue aussi.
    for (const who of ["m.kettani", "t.mansouri", "b.haddad", "y.sabri", "f.alaoui"]) {
      expect(cloche(who, "sitrep")[0]).toMatchObject({ sitrepId: res.body.id, state: "strained", note: "Carburant pour six engins" });
    }
    for (const who of ["a.berrami", "w.marrakech", "o.chraibi", "s.bennani"]) expect(cloche(who, "sitrep")).toHaveLength(0);
  });

  it("un responsable civil rend compte au PC opérationnel, qui ne lit pas les opérations d'ailleurs", async () => {
    const res = await base().post("/api/sitreps").set(await as("resp_shelter", "r.tahiri")).send({ entityKind: "shelter", entityId: "AB-01", state: "overwhelmed" }).expect(201);
    expect(cloche("o.chraibi", "sitrep")[0]).toMatchObject({ sitrepId: res.body.id, state: "overwhelmed" });
    for (const who of ["a.naciri", "k.filali"]) expect(cloche(who, "sitrep")).toHaveLength(1);
    expect(cloche("t.mansouri", "sitrep").map((n) => (n as { sitrepId: string }).sitrepId)).not.toContain(res.body.id);
  });

  it("la synthèse va au COIA, les autorités civiles ne la lisent pas", async () => {
    const synthese = { incidentId: SEISME, audience: "coia", state: "strained", situation: "Le 3e Bataillon du Génie rouvre la piste d'Aghbar.", asks: "Un second HMC" };
    const res = await base().post("/api/points").set(await as("far_operations", "b.haddad")).send(synthese).expect(201);
    expect(res.body).toMatchObject({ audience: "coia", byRole: "far_operations", figures: { dead: 34, units: expect.any(Number) } });
    expect(cloche("a.berrami", "point")[0]).toMatchObject({ pointId: res.body.id, audience: "coia" });
    expect((await board("coia", "a.berrami")).points.map((p) => p.id)).toContain(res.body.id);
    for (const [role, who] of [["wali", "w.marrakech"], ["interieur", "s.guerraoui"], ["pco_operations", "o.chraibi"]] as const) {
      const lu = await board(role, who);
      expect(lu.points.length).toBeGreaterThan(0);
      expect(lu.points.every((p) => p.audience === "civil" && p.figures.units === undefined)).toBe(true);
      expect(cloche(who, "point")).toHaveLength(0);
    }
  });

  it("un point de situation ne nomme pas un moyen militaire que les autorités civiles ne voient pas (400)", async () => {
    const far = await as("far_chef", "t.mansouri");
    const point = { incidentId: SEISME, audience: "civil", state: "strained", situation: "Le 3e Bataillon du Génie rouvre la piste d'Aghbar." };
    const refus = await base().post("/api/points").set(far).send(point).expect(400);
    expect(String(refus.body.message)).toMatch(/3e Bataillon du Génie/);
    const res = await base().post("/api/points").set(far).send({ ...point, situation: "Le génie rouvre la piste d'Aghbar." }).expect(201);
    for (const who of ["s.guerraoui", "w.marrakech", "a.naciri", "o.chraibi", "i.ouazzani"]) expect(cloche(who, "point")[0]).toMatchObject({ pointId: res.body.id });
    expect(cloche("w.casa", "point")).toHaveLength(0);
  });

  it("seul le PC FAR écrit, et pour l'opération qu'il conduit (403)", async () => {
    const point = { incidentId: SEISME, audience: "coia", state: "nominal", situation: "RAS" };
    for (const [role, who] of [["far_logistique", "f.alaoui"], ["pct_chef", "m.kettani"], ["coia", "a.berrami"], ["wali", "w.marrakech"], ["resp_unit", "n.fassi"]] as const) {
      await base().post("/api/points").set(await as(role, who)).send(point).expect(403);
    }
    await base().post("/api/points").set(await as("far_chef", "t.mansouri")).send({ ...point, incidentId: "INC-2612" }).expect(403);
    expect((await board("far_chef", "t.mansouri")).writesFor).toEqual(expect.arrayContaining([SEISME]));
    expect((await board("coia", "a.berrami")).writesFor).toEqual([]);
    await base().post("/api/points").set(await as("far_chef", "t.mansouri")).send({ ...point, nextAt: "2020-01-01T00:00:00Z" }).expect(400);
  });

  it("sans PC FAR, le PC opérationnel écrit : le COIA est prévenu, et les civils relisent ce qu'ils lui ont dit", async () => {
    const SANS = "INC-2612";
    const point = { incidentId: SANS, audience: "coia", state: "strained", situation: "Les pompiers tiennent le quartier, deux rues restent coupées.", asks: "Un détachement de sauvetage lourd" };
    for (const [role, who] of [["wali", "w.casa"], ["pco_logistique", "k.filali"], ["pco_operations", "o.chraibi"], ["pct_chef", "m.kettani"], ["coia", "a.berrami"]] as const) {
      await base().post("/api/points").set(await as(role, who)).send(point).expect(403);
    }
    const nomme = await base().post("/api/points").set(await as("pco_operations", "o.kadiri")).send({ ...point, asks: "Le 3e Bataillon du Génie" }).expect(400);
    expect(String(nomme.body.message)).toMatch(/3e Bataillon du Génie/);

    const res = await base().post("/api/points").set(await as("pco_operations", "o.kadiri")).send(point).expect(201);
    expect(res.body).toMatchObject({ audience: "coia", desk: "pco", byRole: "pco_operations", figures: { units: expect.any(Number) } });
    expect(Object.keys(res.body.figures).filter((k: string) => k.startsWith("military"))).toEqual([]);
    expect(cloche("a.berrami", "point")[0]).toMatchObject({ pointId: res.body.id, audience: "coia", desk: "pco" });
    expect((await board("wali", "w.casa")).points.map((p) => p.id)).toEqual([res.body.id]);

    // Un PC FAR arrive : c'est lui qui écrit, et les points déjà publiés restent lus.
    expect((await board("pco_operations", "o.kadiri")).writesFor).toContain(SANS);
    await base()
      .post(`/api/incidents/${SANS}/command`)
      .set(await as("coia", "a.berrami"))
      .send({ far: { chef: "r.benjelloun" } })
      .expect(200);
    const apres = await board("pco_operations", "o.kadiri");
    expect(apres.writesFor).not.toContain(SANS);
    expect(apres.points.map((p) => p.id)).toContain(res.body.id);
    await base().post("/api/points").set(await as("pco_operations", "o.kadiri")).send(point).expect(403);
  });

  it("un compte hors de l'opération n'en lit aucun point", async () => {
    expect((await board("wali", "w.casa")).points.filter((p) => p.incidentId === SEISME)).toEqual([]);
    await base().get("/api/points").expect(401);
    await base().get("/api/points").set(await as("resp_unit", "n.fassi")).expect(403);
  });
});
