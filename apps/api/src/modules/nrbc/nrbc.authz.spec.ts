// ============================================================================
// IRIS — identifier le danger NRBC via HTTP (ADR 0065) : qui le fait, sur quelle
// opération, et qui l'apprend
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { NoticesService } from "@/modules/realtime/notices.service";

/** La fuite de chlore du port de Casablanca. */
const FUITE = "INC-2612";
const SEISME = "INC-2616";

describe("Le danger NRBC via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (role: string, username: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const identify = async (role: string, who: string, body: object, id = FUITE) => base().patch(`/api/nrbc/incidents/${id}`).set(await as(role, who)).send(body);
  const hazards = (matricule: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === "hazard");

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ApiPipe());
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it("le PC opérationnel identifie la substance ; le Wali et la logistique n'en décident pas (403)", async () => {
    for (const [role, who] of [["wali", "w.casa"], ["pco_logistique", "k.filali"], ["resp_unit", "n.fassi"]] as const) {
      expect((await identify(role, who, { family: "C", substanceId: "ammonia" })).status).toBe(403);
    }
    const res = await identify("pco_operations", "o.kadiri", { family: "C", substanceId: "ammonia", spill: "small", release: "continuous" });
    expect([res.status, res.body.nrbc]).toEqual([200, { family: "C", substanceId: "ammonia", spill: "small", release: "continuous" }]);
  });

  it("tous ceux de l'opération l'apprennent, avec la distance d'isolement ; redit à l'identique, personne", async () => {
    const chlore = { family: "C", substanceId: "chlorine", spill: "large" };
    expect((await identify("coia", "a.berrami", chlore)).status).toBe(200);
    expect(hazards("o.kadiri")).toHaveLength(1);
    expect(hazards("o.kadiri")[0]).toMatchObject({ incidentId: FUITE, family: "C", substance: { fr: "Chlore" }, isolationM: expect.any(Number) });
    expect(hazards("o.chraibi")).toHaveLength(0);
    expect((await identify("coia", "a.berrami", chlore)).status).toBe(200);
    expect(hazards("o.kadiri")).toHaveLength(1);
  });

  it("hors de sa région, ou de son opération, l'incident n'existe pas (404), panache compris", async () => {
    expect((await identify("pco_technique", "l.berrada", { family: "C" })).status).toBe(404);
    expect((await identify("far_operations", "b.haddad", { family: "C" })).status).toBe(404);
    await base().get(`/api/nrbc/plume/${FUITE}`).set(await as("wali", "w.marrakech")).expect(404);
    await base().get(`/api/nrbc/plume/${FUITE}`).set(await as("wali", "w.casa")).expect(200);
  });

  it("qui lit l'opération lit la fiche de sa substance, sans ouvrir le référentiel (ADR 0098)", async () => {
    const hopital = await as("resp_hospital", "s.moutaouakil");
    const res = await base().get(`/api/nrbc/incidents/${FUITE}/substance`).set(hopital).expect(200);
    expect(res.body).toMatchObject({ id: "chlorine", sheet: { ppe: expect.any(String) }, large: { isolationM: expect.any(Number) } });
    await base().get("/api/nrbc/substances/chlorine").set(hopital).expect(403);
    await base().get("/api/nrbc/library").set(hopital).expect(403);
    // Hors de portée, ou sans substance identifiée : il n'y a rien à lire.
    await base().get(`/api/nrbc/incidents/${FUITE}/substance`).set(await as("wali", "w.marrakech")).expect(404);
    await base().get(`/api/nrbc/incidents/${SEISME}/substance`).set(await as("coia", "a.berrami")).expect(404);
  });

  it("refuse une substance absente du catalogue (400) et un incident d'une autre nature (409)", async () => {
    expect((await identify("coia", "a.berrami", { family: "C", substanceId: "eau-de-javel-maison" })).status).toBe(400);
    expect((await identify("coia", "a.berrami", { family: "C" }, SEISME)).status).toBe(409);
    // Une seule porte : la correction de la fiche ne porte plus ce volet.
    await base().patch(`/api/incidents/${FUITE}`).set(await as("coia", "a.berrami")).send({ nrbc: { family: "R" } }).expect(400);
  });

  it("une autre famille n'emporte ni substance ni ampleur", async () => {
    const res = await identify("coia", "a.berrami", { family: "R", substanceId: "chlorine", spill: "large" });
    expect(res.body.nrbc).toEqual({ family: "R" });
    // Dit par un autre, le COIA l'apprend : la nature du danger décide d'un PC FAR.
    expect((await identify("pco_operations", "o.kadiri", { family: "C", substanceId: "ammonia" })).status).toBe(200);
    expect(hazards("a.berrami")[0]).toMatchObject({ incidentId: FUITE, substance: { fr: expect.stringContaining("mmoniac") } });
  });
});
