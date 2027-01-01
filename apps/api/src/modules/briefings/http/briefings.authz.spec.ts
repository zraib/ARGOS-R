// ============================================================================
// IRIS — le briefing via HTTP : qui le signe, qui le lit, ce que l'autre côté
// en reçoit (ADR 0091)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

const SEISME = "INC-2616";
const COIA = ["coia", "a.berrami"] as const;
const CHEF = ["far_chef", "t.mansouri"] as const;
const PLAN = ["far_planification", "d.rami"] as const;
const PCO = ["pco_operations", "o.chraibi"] as const;
const WALI = ["wali", "w.marrakech"] as const;
const ADMIN = ["admin", "h.alami"] as const;
const UNITE = ["resp_unit", "s.bennani"] as const;
type Who = readonly [string, string];
interface Seen { id: string; n: number; side: string; parts: { situation: string }; given?: { parts?: { situation: string } }; withdrawn?: { reason?: string }; mayChange: boolean }

describe("Briefing via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async ([role, username]: Who) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const path = (rest = "", incident = SEISME) => `/api/incidents/${incident}/briefings${rest}`;
  const fix = async (who: Who, situation = "La piste est rouverte.", status = 201, incident = SEISME) => (await base().post(path("", incident)).set(await as(who)).send({ situation }).expect(status)).body as Seen;
  const act = async (who: Who, rest: string, body: object, status = 200) => (await base().post(path(rest)).set(await as(who)).send(body).expect(status)).body as Seen & { message: string };
  const board = async (who: Who) => (await base().get(path()).set(await as(who)).expect(200)).body as { briefings: Seen[]; writes: boolean };
  const seen = async (who: Who, id: string) => (await board(who)).briefings.find((b) => b.id === id);
  const latest = async (who: Who) => ((await base().get("/api/briefings").set(await as(who)).expect(200)).body.latest as { id: string; incidentId: string }[]).filter((x) => x.incidentId === SEISME).map((x) => x.id);
  const bell = ([, matricule]: Who, id: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === "briefing" && n.briefingId === id);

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

  it("signé par un officier du PC, il est lu de son côté ; l'autre ne le voit pas", async () => {
    const b = await fix(PLAN);
    expect(b).toMatchObject({ side: "military", mayChange: true });
    expect(await seen(CHEF, b.id)).toMatchObject({ n: b.n, mayChange: true });
    expect(await seen(ADMIN, b.id)).toMatchObject({ mayChange: false });
    expect(await seen(PCO, b.id)).toBeUndefined();
    expect(bell(COIA, b.id)).toHaveLength(1);
    expect(bell(PLAN, b.id)).toHaveLength(0);
    expect(bell(WALI, b.id)).toHaveLength(0);
    expect(await latest(CHEF)).toEqual([b.id]);
  });

  it("donné aux civils, ils lisent le texte choisi pour eux, sans moyen militaire caché", async () => {
    const b = await fix(CHEF, "Le détachement tient le col.");
    const units = (await base().get("/api/units").set(await as(CHEF)).expect(200)).body as { nom: string; corps?: string }[];
    const hidden = units.filter((u) => !["pc", "dgsn", "fa"].includes(u.corps ?? "")).slice(-1)[0].nom;
    const refused = await act(CHEF, `/${b.id}/give`, { situation: `${hidden} tient le col.` }, 400);
    expect(refused.message).toContain(hidden);
    expect(await act(CHEF, `/${b.id}/give`, { situation: "Le col est tenu." })).toMatchObject({ parts: { situation: "Le détachement tient le col." }, given: { parts: { situation: "Le col est tenu." } } });
    const forCivil = await seen(WALI, b.id);
    expect(forCivil).toMatchObject({ parts: { situation: "Le col est tenu." }, mayChange: false });
    expect(forCivil?.given?.parts).toBeUndefined();
    expect(await latest(WALI)).toEqual([b.id]);
    expect(bell(WALI, b.id)).toHaveLength(1);
    await act(PCO, `/${b.id}/give`, { situation: "x" }, 403);
    await act(PCO, `/${b.id}/withdraw`, { reason: "x" }, 403);
  });

  it("le PC opérationnel signe le sien et le donne aux militaires", async () => {
    const b = await fix(PCO, "Deux écoles ouvertes aux familles.");
    expect(b.side).toBe("civil");
    await act(CHEF, `/${b.id}/give`, { situation: "x" }, 404);
    await act(PCO, `/${b.id}/give`, { situation: "Deux écoles ouvertes aux familles." });
    expect(await seen(CHEF, b.id)).toMatchObject({ side: "civil", mayChange: false });
    // Chacun garde le sien pour référence, même si l'autre en a donné un depuis.
    const after = await fix(CHEF, "Le col est tenu.");
    await act(CHEF, `/${after.id}/give`, { situation: "Le col est tenu." });
    expect(await latest(WALI)).toEqual([b.id]);
    expect(await latest(CHEF)).toEqual([after.id]);
  });

  it("retiré, il reste au registre avec son motif, qui ne sort pas de son côté", async () => {
    const b = await fix(CHEF);
    await act(CHEF, `/${b.id}/give`, { situation: "Version civile." });
    await act(CHEF, `/${b.id}/withdraw`, { reason: "" }, 400);
    await act(CHEF, `/${b.id}/withdraw`, { reason: "Chiffres d'une autre opération" });
    expect(await seen(COIA, b.id)).toMatchObject({ withdrawn: { reason: "Chiffres d'une autre opération" }, mayChange: false });
    expect((await seen(WALI, b.id))?.withdrawn).toBeDefined();
    expect((await seen(WALI, b.id))?.withdrawn?.reason).toBeUndefined();
  });

  it("lit sans signer qui suit l'opération ; hors de portée ou close, rien", async () => {
    for (const who of [WALI, ADMIN]) await fix(who, "x", 403);
    expect((await board(WALI)).writes).toBe(false);
    await base().get(path()).set(await as(UNITE)).expect(403);
    await base().post(path()).set(await as(CHEF)).send({ next: "sans situation" }).expect(400);
  });
});
