// ============================================================================
// IRIS — salles vocales via HTTP : qui entre, qui parle à qui, qui crée une salle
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

  it("chaque rôle voit les salles, le Responsable Équipement compris ; sans session, non", async () => {
    await base().get("/api/comms/voice").expect(401);
    const b = await board(await auth("pct_chef"));
    expect(b.rooms.map((r) => r.channelId)).toEqual(expect.arrayContaining(["v1", "v2"]));
    expect(b.maxPerRoom).toBe(8);
    expect(b.iceServers).toEqual([]);
    await base().get("/api/comms/voice").set(await auth("resp_equipment")).expect(200);
    await base().get("/api/comms/voice").expect(401);
  });

  it("entrer, se mettre en relation, couper son micro, sortir", async () => {
    const pco_operations = await auth("pco_operations");
    const pct_chef = await auth("pct_chef");
    await base().post("/api/comms/voice/v1/join").set(pco_operations).send({ session: "sessionO1", tab: "tabsessionO1" }).expect(200);
    const joined = await base().post("/api/comms/voice/v1/join").set(pct_chef).send({ session: "sessionT1", tab: "tabsessionT1" }).expect(200);
    expect(joined.body.participants.map((p: Participant) => p.matricule)).toEqual(["t-pco_operations", "t-pct_chef"]);
    expect(joined.body.session).toBe("sessionT1");

    const offre = { session: "sessionT1", to: { matricule: "t-pco_operations", session: "sessionO1" }, description: { type: "offer", sdp: "v=0\r\n" } };
    expect((await base().post("/api/comms/voice/v1/signal").set(pct_chef).send(offre).expect(200)).body).toEqual({ applied: true });
    // Une session remplacée ou absente ne reçoit rien.
    await base().post("/api/comms/voice/v1/signal").set(pct_chef).send({ ...offre, to: { matricule: "t-pco_operations", session: "ancienne1" } }).expect(409);
    // Qui n'est pas dans la salle ne relaie rien.
    await base().post("/api/comms/voice/v1/signal").set(await auth("pct_operations")).send({ ...offre, session: "sessionB1" }).expect(409);
    // Une description ET un candidat : illisible.
    await base().post("/api/comms/voice/v1/signal").set(pct_chef).send({ ...offre, candidate: { candidate: "x" } }).expect(400);

    await base().post("/api/comms/voice/v1/mute").set(pct_chef).send({ session: "sessionT1", muted: true }).expect(200);
    expect((await board(pco_operations)).rooms.find((r) => r.channelId === "v1")?.participants.find((p) => p.matricule === "t-pct_chef")?.muted).toBe(true);

    await base().post("/api/comms/voice/v1/leave").set(pct_chef).send({ session: "sessionT1" }).expect(200);
    await base().post("/api/comms/voice/v1/leave").set(pco_operations).send({ session: "sessionO1" }).expect(200);
    expect(room(await board(pco_operations), "v1")).toEqual([]);
  });

  it("rejoindre une autre salle quitte la première", async () => {
    const pco_operations = await auth("pco_operations");
    await base().post("/api/comms/voice/v1/join").set(pco_operations).send({ session: "sessionO2", tab: "tabsessionO2" }).expect(200);
    await base().post("/api/comms/voice/v2/join").set(pco_operations).send({ session: "sessionO2", tab: "tabsessionO2" }).expect(200);
    const b = await board(pco_operations);
    expect(room(b, "v1")).toEqual([]);
    expect(room(b, "v2")).toEqual(["t-pco_operations"]);
    await base().post("/api/comms/voice/v2/leave").set(pco_operations).send({ session: "sessionO2" }).expect(200);
  });

  it("refuse un canal texte, une salle inconnue, une session illisible et un champ en trop", async () => {
    const pco_operations = await auth("pco_operations");
    await base().post("/api/comms/voice/c1/join").set(pco_operations).send({ session: "sessionO3", tab: "tabsessionO3" }).expect(404);
    await base().post("/api/comms/voice/v404/join").set(pco_operations).send({ session: "sessionO3", tab: "tabsessionO3" }).expect(404);
    await base().post("/api/comms/voice/v1/join").set(pco_operations).send({ session: "x", tab: "tabsessionX1" }).expect(400);
    await base().post("/api/comms/voice/v1/join").set(pco_operations).send({ session: "sessionO3", tab: "tabsessionO3", role: "admin" }).expect(400);
    // Sans onglet, pas de place : rien ne la tiendrait.
    await base().post("/api/comms/voice/v1/join").set(pco_operations).send({ session: "sessionO3" }).expect(400);
    await base().post("/api/comms/voice/v1/mute").set(pco_operations).send({ session: "sessionO3", muted: true }).expect(409);
  });

  it("l'administration crée une salle vocale, restreinte si elle a des membres ; les autres rôles non", async () => {
    const corps = { categoryId: "g3", name: "  Salle  du   PC avancé ", kind: "voice", matricules: ["t-pco_operations"] };
    await base().post("/api/comms/channels").set(await auth("pct_chef")).send(corps).expect(403);
    const cree = await base().post("/api/comms/channels").set(await auth("admin")).send(corps).expect(201);
    expect(cree.body).toMatchObject({ kind: "voice", name: "Salle du PC avancé", members: ["t-pco_operations"] });
    const id = cree.body.id as string;
    expect((await board(await auth("pct_chef"))).rooms.map((r) => r.channelId)).toContain(id);
    await base().post(`/api/comms/voice/${id}/join`).set(await auth("pct_chef")).send({ session: "sessionT4", tab: "tabsessionT4" }).expect(403);
    await base().post(`/api/comms/voice/${id}/join`).set(await auth("pco_operations")).send({ session: "sessionO4", tab: "tabsessionO4" }).expect(200);
    await base().post(`/api/comms/voice/${id}/leave`).set(await auth("pco_operations")).send({ session: "sessionO4" }).expect(200);
  });
});
