// ============================================================================
// IRIS — les croquis de la carte via HTTP : qui dessine, qui lit, qui reprend
// (ADR 0088)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

const SEISME = "INC-2616";
const PLAN = ["far_planification", "d.rami"] as const;
const CHEF = ["far_chef", "t.mansouri"] as const;
const SEC = ["pct_securite", "h.amrani"] as const;
const PCO = ["pco_operations", "o.chraibi"] as const;
const ADMIN = ["admin", "h.alami"] as const;
const SUPER = ["superadmin", "m.zraib"] as const;
const PARC = ["resp_equipment", "e.saidi"] as const;
type Who = readonly [string, string];
interface Seen { id: string; label: string; mine: boolean; may: string[]; color: string; incidentId?: string }

describe("Croquis de la carte via HTTP", () => {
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
  const draw = async (who: Who, body: object, status = 201) => (await base().post("/api/sketches").set(await as(who)).send({ ...trait, ...body }).expect(status)).body as Seen;
  const board = async (who: Who) => (await base().get("/api/sketches").set(await as(who)).expect(200)).body as { sketches: Seen[]; draws: boolean };
  const seen = async (who: Who, id: string) => (await board(who)).sketches.find((s) => s.id === id);
  const trait = { kind: "arrow", label: "Axe nord", color: "blue", points: [[-8.2, 31], [-8.3, 31.1]], incidentId: SEISME, audience: "side" };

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

  it("chaque côté lit les siens, tous lisent ce qui est montré à tous, personne ne lit ce qu'on garde pour soi", async () => {
    const side = await draw(PLAN, {});
    expect(side).toMatchObject({ mine: true, may: ["edit", "erase"] });
    expect(await seen(SEC, side.id)).toMatchObject({ mine: false, may: [] });
    expect(await seen(PCO, side.id)).toBeUndefined();
    expect(await seen(SUPER, side.id)).toMatchObject({ may: ["edit", "erase"] });

    const all = await draw(PLAN, { audience: "all" });
    expect(await seen(PCO, all.id)).toMatchObject({ mine: false, may: [] });

    const mine = await draw(PLAN, { audience: "me" });
    for (const who of [SEC, PCO, SUPER]) expect(await seen(who, mine.id)).toBeUndefined();
    expect(await seen(PLAN, mine.id)).toMatchObject({ mine: true });

    const civil = await draw(PCO, {});
    expect(await seen(PLAN, civil.id)).toBeUndefined();
  });

  it("l'auteur reprend le sien ; le chef de PC efface ce qui encombre son opération ; un autre ne touche à rien", async () => {
    const s = await draw(SEC, {});
    const patch = async (who: Who, body: object, status: number) => (await base().patch(`/api/sketches/${s.id}`).set(await as(who)).send(body).expect(status)).body as Seen;
    expect(await patch(SEC, { color: "red", incidentId: "" }, 200)).toMatchObject({ color: "red", label: "Axe nord" });
    expect((await seen(SEC, s.id))?.incidentId).toBeUndefined();
    // Sans opération, il n'est celui d'aucun PC.
    expect((await seen(CHEF, s.id))?.may).toEqual([]);
    await patch(SEC, { incidentId: SEISME }, 200);
    await patch(CHEF, { color: "green" }, 403);
    await patch(PCO, { color: "green" }, 404);
    await base().delete(`/api/sketches/${s.id}`).set(await as(PLAN)).expect(403);
    await base().delete(`/api/sketches/${s.id}`).set(await as(CHEF)).expect(204);
    expect(await seen(SEC, s.id)).toBeUndefined();
  });

  it("ce qui part vers les civils ne nomme aucun moyen militaire qu'ils ne voient pas", async () => {
    await draw(SEC, { audience: "all", label: "7e Régiment Aéroporté" }, 400);
    await draw(SEC, { audience: "all", incidentId: undefined, note: "Relève par le 7e Régiment Aéroporté" }, 400);
    const kept = await draw(SEC, { label: "7e Régiment Aéroporté" });
    await base().patch(`/api/sketches/${kept.id}`).set(await as(SEC)).send({ audience: "all" }).expect(400);
  });

  it("l'Administration lit sans dessiner, un parc de matériel n'a pas de carte, une opération hors de portée n'existe pas", async () => {
    expect((await board(ADMIN)).draws).toBe(false);
    await draw(ADMIN, {}, 403);
    await base().get("/api/sketches").set(await as(PARC)).expect(403);
    await draw(SEC, { incidentId: "INC-2618" }, 404);
    await draw(SEC, { points: [["x", 31], [-8, 31]] }, 400);
    await draw(SEC, { kind: "star" }, 400);
  });
});
