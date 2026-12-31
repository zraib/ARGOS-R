// ============================================================================
// IRIS — salles vocales via HTTP : qui entre, qui parle à qui, qui voit la salle
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

interface Participant {
  matricule: string;
  session: string;
  muted: boolean;
}
interface Board {
  rooms: { channelId: string; participants: Participant[] }[];
  iceServers: unknown[];
  maxPerRoom: number;
}

describe("Salles vocales — droits et gestes via HTTP", () => {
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
  const board = async (who: Record<string, string>) => (await base().get("/api/comms/voice").set(who).expect(200)).body as Board;
  const room = (b: Board, id: string) => b.rooms.find((r) => r.channelId === id)?.participants.map((p) => p.matricule) ?? [];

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

  /** La liaison des cellules opérations sur le séisme de démonstration. */
  const OPS = "i-inc-2616-l-operations";
  const COMMUN = "i-inc-2616-commun";
  const ordre = () => auth("pco_operations", "o.chraibi");
  const far = () => auth("far_operations", "b.haddad");

  it("tout compte lit l'état des salles, le responsable du matériel compris ; sans session, non", async () => {
    await base().get("/api/comms/voice").expect(401);
    expect(await board(await auth("resp_equipment", "e.saidi"))).toEqual({ rooms: [], maxPerRoom: 8, iceServers: [] });
  });

  it("entrer, se mettre en relation, couper son micro, sortir", async () => {
    const [pco, pc] = [await ordre(), await far()];
    await base().post(`/api/comms/voice/${OPS}/join`).set(pco).send({ session: "sessionO1", tab: "tabsessionO1" }).expect(200);
    const joined = await base().post(`/api/comms/voice/${OPS}/join`).set(pc).send({ session: "sessionT1", tab: "tabsessionT1" }).expect(200);
    expect(joined.body.participants.map((p: Participant) => p.matricule)).toEqual(["o.chraibi", "b.haddad"]);
    expect(joined.body.session).toBe("sessionT1");

    const offre = { session: "sessionT1", to: { matricule: "o.chraibi", session: "sessionO1" }, description: { type: "offer", sdp: "v=0\r\n" } };
    expect((await base().post(`/api/comms/voice/${OPS}/signal`).set(pc).send(offre).expect(200)).body).toEqual({ applied: true });
    // Une session remplacée ou absente ne reçoit rien.
    await base().post(`/api/comms/voice/${OPS}/signal`).set(pc).send({ ...offre, to: { matricule: "o.chraibi", session: "ancienne1" } }).expect(409);
    // Qui n'est pas dans la salle ne relaie rien.
    await base().post(`/api/comms/voice/${OPS}/signal`).set(await auth("pct_operations", "z.lahlou")).send({ ...offre, session: "sessionB1" }).expect(409);
    // Une description ET un candidat : illisible.
    await base().post(`/api/comms/voice/${OPS}/signal`).set(pc).send({ ...offre, candidate: { candidate: "x" } }).expect(400);

    await base().post(`/api/comms/voice/${OPS}/mute`).set(pc).send({ session: "sessionT1", muted: true }).expect(200);
    expect((await board(pco)).rooms.find((r) => r.channelId === OPS)?.participants.find((p) => p.matricule === "b.haddad")?.muted).toBe(true);
    // Qui ne lit pas ce canal ne voit pas qu'on y parle.
    expect(room(await board(await auth("pco_logistique", "k.filali")), OPS)).toEqual([]);

    await base().post(`/api/comms/voice/${OPS}/leave`).set(pc).send({ session: "sessionT1" }).expect(200);
    await base().post(`/api/comms/voice/${OPS}/leave`).set(pco).send({ session: "sessionO1" }).expect(200);
    expect(room(await board(pco), OPS)).toEqual([]);
  });

  it("rejoindre une autre salle quitte la première", async () => {
    const pco = await ordre();
    await base().post(`/api/comms/voice/${OPS}/join`).set(pco).send({ session: "sessionO2", tab: "tabsessionO2" }).expect(200);
    await base().post(`/api/comms/voice/${COMMUN}/join`).set(pco).send({ session: "sessionO2", tab: "tabsessionO2" }).expect(200);
    const b = await board(pco);
    expect(room(b, OPS)).toEqual([]);
    expect(room(b, COMMUN)).toEqual(["o.chraibi"]);
    await base().post(`/api/comms/voice/${COMMUN}/leave`).set(pco).send({ session: "sessionO2" }).expect(200);
  });

  it("refuse un canal que l'on ne voit pas, une session illisible et un champ en trop", async () => {
    const pco = await ordre();
    const entrer = (id: string, corps: object) => base().post(`/api/comms/voice/${id}/join`).set(pco).send(corps);
    // Un collaborateur civil n'entre pas dans la salle du canal militaire : pour lui, elle n'existe pas.
    await entrer("i-inc-2616-militaire", { session: "sessionO3", tab: "tabsessionO3" }).expect(404);
    await entrer("n-inconnu", { session: "sessionO3", tab: "tabsessionO3" }).expect(404);
    await entrer(OPS, { session: "x", tab: "tabsessionX1" }).expect(400);
    await entrer(OPS, { session: "sessionO3", tab: "tabsessionO3", role: "admin" }).expect(400);
    // Sans onglet, pas de place : rien ne la tiendrait.
    await entrer(OPS, { session: "sessionO3" }).expect(400);
    await base().post(`/api/comms/voice/${OPS}/mute`).set(pco).send({ session: "sessionO3", muted: true }).expect(409);
  });

  it("le superadministrateur lit les canaux sans y prendre la parole (403)", async () => {
    await base().post(`/api/comms/voice/${OPS}/join`).set(await auth("superadmin", "m.zraib")).send({ session: "sessionS1", tab: "tabsessionS1" }).expect(403);
  });
});
