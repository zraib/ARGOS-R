// ============================================================================
// IRIS — les signalements via HTTP : qui signale, qui lit, qui tranche
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

describe("Signalements — droits et gestes via HTTP", () => {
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
  const notices = (matricule: string) => app.get(NoticesService).listFor(matricule);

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

  const eboulement = { type: "landslide", title: "Piste coupée", sev: "medium", source: "seen", region: "Marrakech-Safi", place: "Asni", ll: [-7.98, 31.25] };
  type S = { id: string; state: string; region: string; by: string };
  const read = async (role: string, who: string) => (await base().get("/api/signals").set(await auth(role, who)).expect(200)).body as { signals: S[]; canSend: boolean; canDecide: boolean };

  it("chacun lit les siens, et au-delà son territoire", async () => {
    const coia = await read("coia", "a.berrami");
    expect(coia).toMatchObject({ canSend: false, canDecide: true });
    expect(new Set(coia.signals.map((s) => s.region)).size).toBe(2);
    // À trancher d'abord.
    expect(coia.signals.map((s) => s.state)).toEqual(["pending", "pending", "attached", "rejected"]);
    expect((await read("pco_operations", "o.chraibi")).signals.every((s) => s.region === "Marrakech-Safi")).toBe(true);
    expect((await read("resp_shelter", "r.tahiri")).signals.map((s) => s.by)).toEqual(["r.tahiri"]);
    expect(await read("wali", "w.casa")).toMatchObject({ canSend: true, canDecide: false, signals: [{ id: "SIG-001" }] });
    await base().get("/api/signals").expect(401);
    await base().get("/api/signals").set(await auth("pco_communication", "i.ouazzani")).expect(403);
  });

  it("signaler alerte ceux qui tranchent ; un compte régional reste dans sa région", async () => {
    await base().post("/api/signals").set(await auth("coia", "a.berrami")).send(eboulement).expect(403);
    await base().post("/api/signals").set(await auth("wali", "w.casa")).send(eboulement).expect(403);
    await base().post("/api/signals").set(await auth("resp_morgue", "j.bouzid")).send({ ...eboulement, type: "x" }).expect(400);
    await base().post("/api/signals").set(await auth("resp_morgue", "j.bouzid")).send({ ...eboulement, title: "  " }).expect(400);
    const res = await base().post("/api/signals").set(await auth("resp_morgue", "j.bouzid")).send(eboulement).expect(201);
    expect(res.body).toMatchObject({ id: "SIG-005", state: "pending", by: "j.bouzid", byRole: "resp_morgue" });
    for (const who of ["a.berrami", "r.idrissi", "s.guerraoui", "o.chraibi", "t.mansouri", "b.haddad"]) {
      expect(notices(who)[0]).toMatchObject({ kind: "signal", step: "received", signalId: "SIG-005" });
    }
    expect(notices("m.kettani")[0]?.kind).not.toBe("signal");
  });

  it("confirmer ouvre l'incident, avec son canal et ses alertes ; l'auteur l'apprend", async () => {
    const pco = await auth("pco_operations", "o.chraibi");
    const res = await base().post("/api/signals/SIG-005/confirmation").set(pco).send({ sev: "high", note: "Convoi envoyé" }).expect(200);
    expect(res.body).toMatchObject({ state: "confirmed", decision: { by: "o.chraibi", note: "Convoi envoyé" } });
    const inc = (await base().get("/api/incidents").set(pco)).body.find((i: { id: string }) => i.id === res.body.incidentId);
    expect(inc).toMatchObject({ titre: "Piste coupée", sev: "high", st: "open", adresse: "Asni", region: "Marrakech-Safi" });
    expect(notices("j.bouzid").find((n) => n.kind === "signal")).toMatchObject({ step: "confirmed", incidentId: inc.id });
    expect(notices("a.berrami")[0]).toMatchObject({ kind: "incident_declared", incidentId: inc.id });
    await base().post("/api/signals/SIG-005/rejection").set(pco).send({ note: "non" }).expect(409);
  });

  it("rattacher à un incident ouvert, écarter avec une raison ; jamais son propre signalement", async () => {
    const pco = await auth("pco_operations", "o.chraibi");
    await base().post("/api/signals/SIG-004/attachment").set(pco).send({ incidentId: "INC-2612" }).expect(409);
    await base().post("/api/signals/SIG-004/attachment").set(pco).send({ incidentId: "INC-2616" }).expect(200);
    const fil = (await base().get("/api/incidents/INC-2616/dashboard").set(pco)).body.timeline as { txt: string }[];
    expect(fil[0].txt).toContain("SIG-004 rattaché");
    await base().post("/api/signals/SIG-003/rejection").set(pco).send({}).expect(400);
    await base().post("/api/signals/SIG-003/rejection").set(await auth("resp_shelter", "r.tahiri")).send({ note: "x" }).expect(403);
    await base().post("/api/signals/SIG-003/rejection").set(pco).send({ note: "Angines, vu par le médecin" }).expect(200);
    expect(notices("r.tahiri")[0]).toMatchObject({ step: "rejected", note: "Angines, vu par le médecin" });
    const own = (await base().post("/api/signals").set(pco).send(eboulement).expect(201)).body.id;
    await base().post(`/api/signals/${own}/confirmation`).set(pco).send({}).expect(409);
    // Hors de sa vue : inconnu, et non interdit.
    await base().post("/api/signals/SIG-001/rejection").set(pco).send({ note: "x" }).expect(404);
  });
});
