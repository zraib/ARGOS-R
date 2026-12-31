// ============================================================================
// IRIS — les suites d'un incident via HTTP : rattacher, corriger, retirer (ADR 0065)
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import type { Incident, SubIncident } from "@/modules/domain/domain.types";
import { DomainService } from "@/modules/domain/domain.service";

/** Sans PC FAR : le PC opérationnel de Casablanca la conduit. */
const FUITE = "INC-2612";

describe("Les sous-incidents via HTTP", () => {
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
  const path = `/api/incidents/${FUITE}/sub-incidents`;
  const last = (inc: Incident) => inc.subIncidents!.at(-1) as SubIncident;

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

  it("la Cellule opérations du PC opérationnel en rattache un, puis le corrige : il garde son numéro et son heure", async () => {
    const pco = await as("pco_operations", "o.kadiri");
    const pose = last((await base().post(path).set(pco).send({ type: "gas_leak", sev: "low", note: "Bassin 3" }).expect(201)).body);
    const corrige = await base().patch(`${path}/${pose.id}`).set(pco).send({ sev: "high", casualties: { dead: 0, injured: 4, missing: 0 } }).expect(200);
    expect(last(corrige.body)).toMatchObject({ id: pose.id, time: pose.time, createdAt: pose.createdAt, type: "gas_leak", note: "Bassin 3", sev: "high", casualties: { injured: 4 } });
  });

  it("ne corrige pas qui le lit seulement (403), hors de sa région (404), ni avec un sous-type inconnu (400)", async () => {
    const id = last(app.get(DomainService).findIncident(FUITE)!).id;
    await base().patch(`${path}/${id}`).set(await as("pco_logistique", "k.filali")).send({ sev: "low" }).expect(403);
    await base().patch(`${path}/${id}`).set(await as("pco_operations", "o.chraibi")).send({ sev: "low" }).expect(404);
    await base().patch(`${path}/${id}`).set(await as("coia", "a.berrami")).send({ type: "soucoupe" }).expect(400);
    await base().patch(`${path}/${FUITE}-S99`).set(await as("coia", "a.berrami")).send({ sev: "low" }).expect(404);
  });

  it("y nommer une unité, c'est l'affecter : chaque côté les siennes, et un civil ne retire pas celle qu'il ne voit pas", async () => {
    const id = last(app.get(DomainService).findIncident(FUITE)!).id;
    const coia = await as("coia", "a.berrami");
    await base().patch(`${path}/${id}`).set(coia).send({ responders: { units: ["U3"], hospitals: [] } }).expect(200);
    const ordres = (await base().get("/api/missions?kind=order&openOnly=true").set(coia).expect(200)).body.missions as { incidentId: string; payload: { unitId: string } }[];
    expect(ordres.filter((m) => m.payload.unitId === "U3").map((m) => m.incidentId)).toEqual([FUITE]);
    const pco = await as("pco_operations", "o.kadiri");
    await base().patch(`${path}/${id}`).set(pco).send({ responders: { units: ["U4"], hospitals: [] } }).expect(403);
    const res = await base().patch(`${path}/${id}`).set(pco).send({ responders: { units: ["U7"], hospitals: [] } }).expect(200);
    expect(last(res.body).responders?.units).toEqual(["U7"]);
    expect(last(app.get(DomainService).findIncident(FUITE)!).responders?.units).toEqual(["U7", "U3"]);
  });

  it("en retirer un ne redonne pas son numéro à un autre", async () => {
    const coia = await as("coia", "a.berrami");
    const n = (s: SubIncident) => Number(s.id.split("-S").at(-1));
    const un = last((await base().post(path).set(coia).send({ type: "gas_leak", sev: "low" }).expect(201)).body);
    const deux = last((await base().post(path).set(coia).send({ type: "gas_leak", sev: "low" }).expect(201)).body);
    await base().delete(`${path}/${un.id}`).set(coia).expect(200);
    const trois = last((await base().post(path).set(coia).send({ type: "gas_leak", sev: "low" }).expect(201)).body);
    expect(n(trois)).toBe(n(deux) + 1);
  });
});
