// ============================================================================
// IRIS — la main courante via HTTP : qui la tient, qui la lit, ce qui en reste
// (ADR 0090)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

const SEISME = "INC-2616";
const COIA = ["coia", "a.berrami"] as const;
const CHEF = ["far_chef", "t.mansouri"] as const;
const PLAN = ["far_planification", "d.rami"] as const;
const SEC = ["pct_securite", "h.amrani"] as const;
const PCO = ["pco_operations", "o.chraibi"] as const;
const WALI = ["wali", "w.marrakech"] as const;
const ADMIN = ["admin", "h.alami"] as const;
const SUPER = ["superadmin", "m.zraib"] as const;
const UNITE = ["resp_unit", "s.bennani"] as const;
type Who = readonly [string, string];
interface Line { id: string; n: number; event?: string; side: string; audience: string; mayAmend: boolean; revisions?: { event?: string }[]; struck?: { reason: string } }

describe("Main courante via HTTP", () => {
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
  const at = () => new Date(Date.now() - 60_000).toISOString();
  const path = (rest = "", incident = SEISME) => `/api/incidents/${incident}/logbook${rest}`;
  const write = async (who: Who, body: object, status = 201, incident = SEISME) => (await base().post(path("", incident)).set(await as(who)).send({ at: at(), event: "Réplique ressentie", ...body }).expect(status)).body as Line;
  const book = async (who: Who) => (await base().get(path()).set(await as(who)).expect(200)).body as { entries: Line[]; writes: boolean };
  const seen = async (who: Who, id: string) => (await book(who)).entries.find((e) => e.id === id);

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

  it("chaque côté tient la sienne et lit ce que l'autre en montre", async () => {
    const own = await write(PLAN, {});
    expect(own).toMatchObject({ side: "military", audience: "side", mayAmend: true });
    expect(await seen(SEC, own.id)).toMatchObject({ mayAmend: true });
    expect(await seen(COIA, own.id)).toBeDefined();
    expect(await seen(PCO, own.id)).toBeUndefined();

    const civil = await write(PCO, { event: "RN10 dégagée", audience: "all" });
    expect(await seen(CHEF, civil.id)).toMatchObject({ side: "civil", mayAmend: false });
    expect(await seen(WALI, civil.id)).toMatchObject({ mayAmend: false });
    expect((await book(WALI)).writes).toBe(false);
  });

  it("lit sans écrire qui suit l'opération ; le responsable d'une unité ne la lit pas", async () => {
    for (const who of [WALI, ADMIN]) await write(who, {}, 403);
    expect((await book(ADMIN)).entries.length).toBeGreaterThan(0);
    await base().get(path()).set(await as(UNITE)).expect(403);
    await write(PLAN, {}, 404, "INC-2618");
  });

  it("une ligne corrigée garde ce qu'elle disait, pour son côté seulement ; rayée, elle reste", async () => {
    const line = await write(SEC, { event: "Deux douars sans contact" });
    const fix = async (who: Who, body: object, status: number) => (await base().patch(path(`/${line.id}`)).set(await as(who)).send({ at: at(), ...body }).expect(status)).body as Line;
    await fix(PCO, { event: "x" }, 404);
    expect(await fix(CHEF, { event: "Trois douars sans contact", audience: "all" }, 200)).toMatchObject({ audience: "all", revisions: [{ event: "Deux douars sans contact" }] });
    const shared = await seen(PCO, line.id);
    expect(shared).toMatchObject({ event: "Trois douars sans contact", mayAmend: false });
    expect(shared?.revisions).toBeUndefined();
    await fix(PCO, { event: "x" }, 403);

    await base().post(path(`/${line.id}/strike`)).set(await as(SEC)).send({ reason: "Doublon" }).expect(200);
    expect(await seen(SEC, line.id)).toMatchObject({ struck: { reason: "Doublon" }, mayAmend: false });
    await base().delete(path(`/${line.id}`)).set(await as(SUPER)).expect(404);
  });

  it("ce que les civils liront ne nomme aucun moyen militaire qu'ils ne voient pas ; une heure à venir est refusée", async () => {
    await write(SEC, { audience: "all", event: "Relève par le 7e Régiment Aéroporté" }, 400);
    const kept = await write(SEC, { event: "Relève par le 7e Régiment Aéroporté" });
    await base().patch(path(`/${kept.id}`)).set(await as(SEC)).send({ at: at(), event: "Relève par le 7e Régiment Aéroporté", audience: "all" }).expect(400);
    await write(SEC, { at: new Date(Date.now() + 3_600_000).toISOString() }, 400);
    await write(SEC, { event: "", action: "" }, 400);
  });
});
