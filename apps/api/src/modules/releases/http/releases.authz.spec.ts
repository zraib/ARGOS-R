// ============================================================================
// IRIS — le circuit d'un communiqué via HTTP : qui rédige, qui vérifie, qui
// approuve, et qui est prévenu à chaque pas (réponse 80, ADR 0055)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";

const SEISME = "INC-2616";
const COM = ["pco_communication", "i.ouazzani"] as const;
const FAR = ["far_chef", "t.mansouri"] as const;
const WALI = ["wali", "w.marrakech"] as const;
const COIA = ["coia", "a.berrami"] as const;
type Who = readonly [string, string];

describe("Communiqués de presse via HTTP", () => {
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
  const bells = (matricule: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === "release") as { step: string; releaseId: string; note?: string }[];
  const post = async (who: Who, path: string, body: object, status: number) => (await base().post(`/api/releases${path}`).set(await as(who)).send(body).expect(status)).body;
  const board = async (who: Who) => (await base().get("/api/releases").set(await as(who)).expect(200)).body as { releases: { id: string; stage: string; may: string[]; awaitsMe: boolean; hiddenName?: string }[]; writesFor: string[] };
  const seen = async (who: Who, id: string) => (await board(who)).releases.find((r) => r.id === id);
  const text = { incidentId: SEISME, title: "Trois abris ouverts", text: "Trois abris sont ouverts à Amizmiz." };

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

  it("un brouillon reste dans la Cellule communication ; envoyé, il va droit au Wali s'il ne parle pas des militaires", async () => {
    const r = await post(COM, "", text, 201);
    expect(r).toMatchObject({ stage: "draft", may: ["send", "edit", "drop"], awaitsMe: false });
    expect(await seen(WALI, r.id)).toBeUndefined();
    expect(await seen(FAR, r.id)).toBeUndefined();

    expect(await post(COM, `/${r.id}/send`, {}, 200)).toMatchObject({ stage: "approval" });
    expect(bells("w.marrakech")[0]).toMatchObject({ releaseId: r.id, step: "approval" });
    expect(bells("t.mansouri").map((n) => n.releaseId)).not.toContain(r.id);
    expect(await seen(WALI, r.id)).toMatchObject({ may: ["approve", "return"], awaitsMe: true });
    // Le PC FAR le lit, et peut encore le renvoyer.
    expect(await seen(FAR, r.id)).toMatchObject({ may: ["return"], awaitsMe: false });
    await post(FAR, `/${r.id}/approve`, { version: 1 }, 403);
    await post(WALI, `/${r.id}/approve`, { version: 9 }, 409);
    expect(await post(WALI, `/${r.id}/approve`, { version: 1 }, 200)).toMatchObject({ stage: "approved" });
    expect(bells("i.ouazzani")[0]).toMatchObject({ releaseId: r.id, step: "approved" });
    // Le Wali se ravise tant que rien n'est sorti.
    expect((await seen(WALI, r.id))?.may).toEqual(["return"]);

    await post(COM, `/${r.id}/issue`, { outlets: [] }, 400);
    expect(await post(COM, `/${r.id}/issue`, { outlets: ["agency"] }, 200)).toMatchObject({ stage: "out", may: ["correct"] });
    for (const who of ["w.marrakech", "s.guerraoui", "a.naciri", "o.chraibi", "t.mansouri"]) expect(bells(who)[0]).toMatchObject({ releaseId: r.id, step: "out" });
    expect(await post(COM, "", { ...text, corrects: r.id }, 201)).toMatchObject({ corrects: r.id });
  });

  it("un texte qui parle des militaires passe par le PC FAR, qui lit s'il nomme un moyen caché aux civils", async () => {
    const r = await post(COM, "", { ...text, text: "Le 3e Bataillon du Génie rouvre la piste.", send: true }, 201);
    expect(r).toMatchObject({ stage: "check", checkFor: "military", desk: "far" });
    expect(r.hiddenName).toBeUndefined();
    for (const who of ["t.mansouri", "d.rami", "b.haddad"]) expect(bells(who)[0]).toMatchObject({ releaseId: r.id, step: "check" });
    expect(bells("f.alaoui")).toHaveLength(0);
    expect(await seen(FAR, r.id)).toMatchObject({ awaitsMe: true, hiddenName: expect.stringContaining("3e Bataillon du Génie") });
    expect((await seen(WALI, r.id))?.may).toEqual(["return"]);
    await post(WALI, `/${r.id}/check`, { version: 1 }, 403);
    await post(COIA, `/${r.id}/check`, { version: 1 }, 403);

    // Le motif sera lu par des civils.
    await post(FAR, `/${r.id}/return`, { note: "Retirez le 3e Bataillon du Génie." }, 400);
    expect(await post(FAR, `/${r.id}/return`, { note: "Dites « le génie »." }, 200)).toMatchObject({ stage: "draft" });
    expect(bells("i.ouazzani")[0]).toMatchObject({ releaseId: r.id, step: "returned", note: "Dites « le génie »." });
    expect(await seen(COM, r.id)).toMatchObject({ awaitsMe: true });

    const again = await base().patch(`/api/releases/${r.id}`).set(await as(COM)).send({ title: text.title, text: "Le génie rouvre la piste.", send: true }).expect(200);
    expect(again.body).toMatchObject({ stage: "check", version: 2 });
    expect(await post(FAR, `/${r.id}/check`, { version: 2 }, 200)).toMatchObject({ stage: "approval" });
  });

  it("sans PC FAR en place, le COIA vérifie", async () => {
    const spy = jest.spyOn(app.get(UsersService), "listDeployedOn").mockReturnValue([]);
    const r = await post(COM, "", { ...text, askCheck: true, send: true }, 201);
    expect(r).toMatchObject({ stage: "check", checkFor: "asked", desk: "coia" });
    expect(bells("a.berrami")[0]).toMatchObject({ releaseId: r.id, step: "check" });
    expect(await seen(COIA, r.id)).toMatchObject({ may: ["check", "return"], awaitsMe: true });
    expect(await post(COIA, `/${r.id}/check`, { version: 1 }, 200)).toMatchObject({ stage: "approval" });
    spy.mockRestore();
  });

  it("chacun à sa place : ni les autres cellules, ni un Wali d'ailleurs, ni un responsable (403)", async () => {
    for (const who of [WALI, FAR, COIA, ["pco_operations", "o.chraibi"], ["interieur", "s.guerraoui"], ["admin", "h.alami"]] as Who[]) await post(who, "", text, 403);
    await base().get("/api/releases").set(await as(["resp_unit", "n.fassi"])).expect(403);
    await base().get("/api/releases").expect(401);
    const casa = ["wali", "w.casa"] as const;
    expect((await board(casa)).releases).toEqual([]);
    await post(casa, "/CP-0002/approve", { version: 1 }, 403);
    await post(COM, "", { ...text, incidentId: "INC-0000" }, 403);
    expect((await board(COM)).writesFor).toContain(SEISME);
    expect((await board(WALI)).writesFor).toEqual([]);
  });
});
