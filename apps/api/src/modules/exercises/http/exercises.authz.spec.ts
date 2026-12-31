// ============================================================================
// IRIS — les exercices via HTTP : qui ouvre, qui entre, qui est prévenu
// (réponse 83, ADR 0060). Le monde de l'exercice est ici un double : le vrai
// lance un second processus.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { EXERCISE_WORLD, ExerciseWorldError, type ExerciseWorld, type StartingState } from "@/modules/exercises/ports/exercises.ports";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";

const COIA = ["coia", "a.berrami"] as const;
const WALI = ["wali", "w.marrakech"] as const;
const DUO = ["resp_hospital", "l.bennis"] as const;
const ADMIN = ["admin", "h.alami"] as const;
type Who = readonly [string, string];

class FakeWorld implements ExerciseWorld {
  running: string | null = null;
  broken = false;
  starting: StartingState = {};
  admitted = 0;
  erased: string[] = [];
  prepare(_id: string, starting: StartingState) {
    this.starting = starting;
  }
  async run(id: string) {
    if (this.broken) throw new ExerciseWorldError("L'exercice n'a pas démarré à temps.");
    this.running = id;
  }
  async stop() {
    this.running = null;
  }
  erase(id: string) {
    this.erased.push(id);
  }
  admit() {
    this.admitted += 1;
  }
  async pass(username: string, role: string, entity?: string) {
    return [username, role, entity].filter(Boolean).join("/");
  }
}

describe("Exercices via HTTP", () => {
  let app: INestApplication;
  const world = new FakeWorld();
  const base = () => request(app.getHttpServer());
  const as = async ([role, username]: Who) => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return { Authorization: `Bearer ${res.body.access_token as string}` };
  };
  const post = async (who: Who, path: string, body: object, status: number) => (await base().post(`/api/exercises${path}`).set(await as(who)).send(body).expect(status)).body;
  const board = async (who: Who) => (await base().get("/api/exercises").set(await as(who)).expect(200)).body as { open: { id: string } | null; canRun: boolean; exercises: { id: string; status: string }[] };
  const bells = (matricule: string) => app.get(NoticesService).listFor(matricule).filter((n) => n.kind === "exercise") as { step: string; note?: string }[];

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EXERCISE_WORLD).useValue(world).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it("un exercice qui ne démarre pas ne laisse rien derrière lui", async () => {
    world.broken = true;
    await post(COIA, "", { name: "Raté", start: "sample" }, 503);
    world.broken = false;
    expect(await board(COIA)).toMatchObject({ open: null, exercises: [], canRun: true });
    expect(world.erased).toEqual(["EX-1"]);
    expect(bells("w.marrakech")).toEqual([]);
  });

  it("le COIA ouvre, chacun est prévenu et entre avec son rôle", async () => {
    await post(WALI, "", { name: "Séisme de nuit", start: "means" }, 403);
    await post(COIA, "", { name: "Séisme de nuit", start: "jeu" }, 400);
    const x = await post(COIA, "", { name: "Séisme de nuit", goal: "Tenir deux heures", start: "means" }, 201);
    expect(x).toMatchObject({ status: "open", openedByName: expect.any(String), participants: [] });
    expect(x).not.toHaveProperty("openedBy");
    await post(COIA, "", { name: "Un autre", start: "means" }, 409);
    expect(bells("w.marrakech")).toMatchObject([{ step: "opened", note: "Tenir deux heures" }]);
    expect(bells("a.berrami")).toEqual([]);

    expect(await board(WALI)).toMatchObject({ canRun: false, open: { id: x.id } });
    expect(await post(WALI, `/${x.id}/enter`, {}, 200)).toMatchObject({ access_token: "w.marrakech/wali", role: "wali", exercise: { participants: [{ username: "w.marrakech", role: "wali" }] } });
    expect(world.admitted).toBe(1);
    await post(WALI, "/EX-99/enter", {}, 404);
  });

  it("un responsable de deux entités entre avec celle qu'il a sous les yeux", async () => {
    const { open } = await board(DUO);
    expect((await post(DUO, `/${open!.id}/enter`, {}, 200)).access_token).toMatch(/^l\.bennis\/resp_hospital$/);
  });

  it("l'exercice reçoit les moyens et les comptes, sans incident, sans victime, sans mot de passe", () => {
    const { iam, domain } = world.starting as { iam: { users: { password?: string; tempPassword: string | null }[] }; domain: { units: unknown[]; incidents: unknown[]; victims: unknown[] } };
    expect(domain.units.length).toBeGreaterThan(5);
    expect(domain).toMatchObject({ incidents: [], victims: [] });
    expect(iam.users.length).toBeGreaterThan(20);
    expect(iam.users.every((u) => u.password === undefined && u.tempPassword === null)).toBe(true);
  });

  it("seuls ceux qui ouvrent ferment, avec un bilan ; les participants l'apprennent", async () => {
    const { open } = await board(COIA);
    await post(WALI, `/${open!.id}/close`, {}, 403);
    await base().delete(`/api/exercises/${open!.id}`).set(await as(ADMIN)).expect(409);
    expect(await post(ADMIN, `/${open!.id}/close`, { lesson: "Le relais a manqué." }, 200)).toMatchObject({ status: "closed", lesson: "Le relais a manqué." });
    expect(world.running).toBeNull();
    expect(bells("w.marrakech")[0]).toMatchObject({ step: "closed", note: "Le relais a manqué." });
    expect(bells("m.kettani").map((n) => n.step)).toEqual(["opened"]);
    await post(WALI, `/${open!.id}/enter`, {}, 409);
    expect(await post(COIA, `/${open!.id}/reopen`, {}, 200)).toMatchObject({ status: "open" });
    await post(COIA, `/${open!.id}/close`, {}, 200);
    await base().delete(`/api/exercises/${open!.id}`).set(await as(COIA)).expect(204);
    expect(await board(COIA)).toMatchObject({ open: null, exercises: [] });
  });

  it("côté exercice, les comptes de la station remplacent ceux d'hier, et la présence reste", () => {
    const seat = new UsersService();
    seat.adopt(app.get(UsersService).registryForExercise());
    expect(seat.everyone()).toEqual(app.get(UsersService).everyone());
    const [first] = seat.everyone();
    seat.adopt({ users: [] });
    expect(seat.everyone()[0]).toBe(first);
  });
});
