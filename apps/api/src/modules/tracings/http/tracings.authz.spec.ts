// ============================================================================
// IRIS — les tracés de la carte via HTTP : qui trace, qui met en place, qui
// lève, qui est prévenu (réponse 51, ADR 0057)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

const SEISME = "INC-2616";
const PLAN = ["far_planification", "d.rami"] as const;
const SEC = ["pct_securite", "h.amrani"] as const;
const PCO = ["pco_operations", "o.chraibi"] as const;
const COIA = ["coia", "a.berrami"] as const;
const WALI = ["wali", "w.marrakech"] as const;
const HMC = ["resp_field_hospital", "n.zerouali"] as const;
const PARC = ["resp_equipment", "e.saidi"] as const;
type Who = readonly [string, string];
interface Seen {
  id: string;
  name: string;
  state: string;
  desk: string;
  may: string[];
  unit?: { id?: string; name?: string; gone: boolean };
  note?: string;
}

describe("Tracés de la carte via HTTP", () => {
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
  const bells = (matricule: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === "tracing") as { step: string; tracingId: string; note?: string }[];
  const post = async (who: Who, path: string, body: object, status: number) => (await base().post(`/api/tracings${path}`).set(await as(who)).send(body).expect(status)).body;
  const board = async (who: Who) => (await base().get("/api/tracings").set(await as(who)).expect(200)).body as { tracings: Seen[]; drawsFor: string[] };
  const seen = async (who: Who, id: string) => (await board(who)).tracings.find((t) => t.id === id);
  const barrage = { incidentId: SEISME, kind: "roadblock", rule: "closed", name: "Pont d'Ijoukak", points: [[-8.16, 31.0]] };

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

  it("le PC FAR prévoit, le PC tactique met en place, et tous ceux que cela concerne le savent", async () => {
    const t = await post(PLAN, "", barrage, 201);
    expect(t).toMatchObject({ state: "planned", desk: "far", may: ["place", "edit", "erase"] });
    expect(bells("h.amrani")[0]).toMatchObject({ tracingId: t.id, step: "planned" });
    expect(bells("o.chraibi").map((n) => n.tracingId)).not.toContain(t.id);
    // Prévu : la conduite le lit, le responsable d'un hôpital de campagne non.
    expect(await seen(COIA, t.id)).toMatchObject({ may: [] });
    expect(await seen(HMC, t.id)).toBeUndefined();

    expect((await seen(SEC, t.id))?.may).toEqual(["place"]);
    await post(PCO, `/${t.id}/place`, {}, 403);
    expect(await post(SEC, `/${t.id}/place`, {}, 200)).toMatchObject({ state: "active", may: [] });
    for (const who of ["d.rami", "t.mansouri", "o.chraibi", "a.naciri", "n.zerouali"]) expect(bells(who)[0]).toMatchObject({ tracingId: t.id, step: "active" });
    expect(await seen(HMC, t.id)).toMatchObject({ state: "active", may: [] });

    // Il a existé : il se lève, il ne s'efface pas.
    await base().delete(`/api/tracings/${t.id}`).set(await as(PLAN)).expect(409);
    await post(SEC, `/${t.id}/lift`, {}, 403);
    expect(await post(PLAN, `/${t.id}/lift`, { note: "Le pont est rouvert." }, 200)).toMatchObject({ state: "lifted", may: [] });
    expect(bells("o.chraibi")[0]).toMatchObject({ tracingId: t.id, step: "lifted", note: "Le pont est rouvert." });
  });

  it("chaque PC tient les siens ; le PC FAR tient aussi ceux du PC tactique", async () => {
    const civil = await post(PCO, "", { ...barrage, name: "Carrefour d'Asni", active: true }, 201);
    expect(civil).toMatchObject({ desk: "pco", state: "active", may: ["lift", "edit"] });
    expect((await seen(PLAN, civil.id))?.may).toEqual([]);
    const tactical = await post(SEC, "", { ...barrage, name: "Gué de Tikht" }, 201);
    expect((await seen(PLAN, tactical.id))?.may).toEqual(["place", "edit", "erase"]);
    expect((await seen(PCO, tactical.id))?.may).toEqual([]);
    await base().patch(`/api/tracings/${tactical.id}`).set(await as(PCO)).send({ name: "Autre" }).expect(403);
    await base().delete(`/api/tracings/${tactical.id}`).set(await as(PLAN)).expect(204);
    expect(await seen(SEC, tactical.id)).toBeUndefined();
  });

  it("ceux qui ne tracent pas lisent ; un parc de matériel n'a pas de carte", async () => {
    for (const who of [COIA, WALI, HMC]) {
      await post(who, "", barrage, 403);
      expect((await board(who)).drawsFor).toEqual([]);
    }
    expect((await board(SEC)).drawsFor).toContain(SEISME);
    await base().get("/api/tracings").set(await as(PARC)).expect(403);
  });

  it("un civil ne lit pas quelle unité militaire tient un barrage, et aucun texte ne la lui nomme", async () => {
    const t = await post(SEC, "", { ...barrage, name: "Col de Tizi", unitId: "U3", active: true }, 201);
    expect(t.unit).toMatchObject({ id: "U3", gone: false });
    expect((await seen(PCO, t.id))?.unit).toEqual({ gone: false });
    await post(SEC, "", { ...barrage, name: "Barrage du 7e Régiment Aéroporté" }, 400);
    await post(SEC, "", { ...barrage, name: "Autre col", unitId: "U1" }, 400);
  });

  it("refuse une forme fausse, une opération close ou hors de portée, et un nom déjà pris", async () => {
    await post(SEC, "", { ...barrage, name: "A", points: [[-8, 31], [-8, 32]] }, 400);
    await post(SEC, "", { ...barrage, name: "A", points: [["x", 31]] }, 400);
    await post(SEC, "", { ...barrage, name: "A", points: [5] }, 400);
    await post(SEC, "", { ...barrage, name: "A", incidentId: "INC-2618" }, 404);
    await post(SEC, "", { ...barrage, name: "Barrage de Ouirgane" }, 409);
  });
});
