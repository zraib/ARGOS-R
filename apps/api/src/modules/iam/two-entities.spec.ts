// ============================================================================
// IRIS — un responsable peut tenir deux entités, et passer de l'une à l'autre
// (réponse 86, ADR 0058)
//
// La session n'agit que sur celle où elle est passée. Le jeton la nomme, le
// registre la confirme à chaque requête : réaffectée ailleurs, la session
// retombe sur la première.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { MyAccess } from "@/modules/iam/iam.controller";
import { UsersService } from "@/modules/iam/users.service";
import { type Assignments, assignmentsAt, chargesOf, keptBy } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";

const DEUX_ABRIS: Assignments = { shelter: "AB-01", second: { role: "resp_shelter", id: "AB-02" } };
const DEUX_MORGUES: Assignments = { morgue: "M3", second: { role: "resp_mobile_morgue", id: "MM1" } };

describe("Deux entités — règles", () => {
  it("dit ce que tient un compte : une entité par nature, et la deuxième de la même", () => {
    expect(chargesOf(["resp_shelter"], { shelter: "AB-01" })).toEqual([{ role: "resp_shelter", kind: "shelter", id: "AB-01" }]);
    expect(chargesOf(["resp_shelter"], DEUX_ABRIS).map((c) => c.id)).toEqual(["AB-01", "AB-02"]);
    expect(chargesOf(["resp_hospital", "resp_field_hospital"], { hospital: "H4", field_hospital: "FH-2" }).map((c) => c.role)).toEqual(["resp_hospital", "resp_field_hospital"]);
    // Deux rôles pour une même nature : chacun la sienne, dans quelque ordre qu'ils soient donnés.
    for (const roles of [["resp_morgue", "resp_mobile_morgue"], ["resp_mobile_morgue", "resp_morgue"]] as Role[][]) {
      expect(chargesOf(roles, DEUX_MORGUES)).toEqual(expect.arrayContaining([expect.objectContaining({ role: "resp_morgue", id: "M3" }), expect.objectContaining({ role: "resp_mobile_morgue", id: "MM1" })]));
    }
    expect(chargesOf(["pct_chef"], { incident: "INC-2616" })).toEqual([]);
  });

  it("met l'entité du moment à la place de sa nature, l'autre à côté", () => {
    expect(assignmentsAt(["resp_shelter"], DEUX_ABRIS, "resp_shelter")).toEqual(DEUX_ABRIS);
    expect(assignmentsAt(["resp_shelter"], DEUX_ABRIS, "resp_shelter", "AB-02")).toEqual({ shelter: "AB-02", second: { role: "resp_shelter", id: "AB-01" } });
    expect(assignmentsAt(["resp_morgue", "resp_mobile_morgue"], DEUX_MORGUES, "resp_mobile_morgue")).toEqual({ morgue: "MM1", second: { role: "resp_morgue", id: "M3" } });
    // Une entité que le compte ne tient pas ne se revendique pas.
    expect(assignmentsAt(["resp_shelter"], DEUX_ABRIS, "resp_shelter", "AB-03")).toEqual(DEUX_ABRIS);
  });

  it("garde l'entité du rôle gardé quand les rôles changent", () => {
    const deux: Role[] = ["resp_morgue", "resp_mobile_morgue"];
    expect(keptBy(["resp_mobile_morgue"], deux, DEUX_MORGUES)).toEqual({ morgue: "MM1" });
    expect(keptBy(["resp_morgue"], deux, DEUX_MORGUES)).toEqual({ morgue: "M3" });
    expect(keptBy(["resp_shelter"], ["resp_shelter"], { ...DEUX_ABRIS, incident: "INC-2616" })).toEqual({ ...DEUX_ABRIS, incident: "INC-2616" });
  });
});

describe("Deux entités — via HTTP", () => {
  let app: INestApplication;
  let users: UsersService;
  const base = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const dev = async (username: string, role: string) => (await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string;
  const me = async (token: string) => (await base().get("/api/iam/me").set(as(token)).expect(200)).body as MyAccess;
  const goTo = async (token: string, role: string, entity: string, status = 201) =>
    (await base().post("/api/auth/select-role").set(as(token)).send({ role, entity }).expect(status)).body.access_token as string;
  const create = async (roles: string[], assignments: object, status = 201, creator = "admin") =>
    (await base().post("/api/iam/users").set(as(await dev("h.alami", creator))).send({ matricule: `r.essai${++n}`, nom: "Essai", roles, assignments }).expect(status)).body;
  let n = 0;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    users = app.get(UsersService);
  });
  afterAll(async () => {
    await app.close();
  });

  it("un hôpital et son hôpital de campagne : la directrice ouvre sur le premier, puis passe à l'autre", async () => {
    const login = (await base().post("/api/auth/login").send({ matricule: "l.bennis", password: "DUO-2026" }).expect(201)).body;
    // Deux entités ne sont pas deux fonctions : rien à choisir avant d'entrer.
    expect(login).toMatchObject({ role: "resp_hospital", mustChooseRole: false });
    const hopital = login.access_token as string;
    expect(await me(hopital)).toMatchObject({
      scope: { hospital: "H4" },
      held: [{ kind: "hospital", id: "H4", name: "Hôpital Militaire Avicenne" }, { kind: "field_hospital", id: "FH-2", name: "HMC Talat N'Yaaqoub" }],
    });
    await base().patch("/api/hospitals/H4").set(as(hopital)).send({ staff: 571 }).expect(200);

    const campagne = await goTo(hopital, "resp_field_hospital", "FH-2");
    expect((await me(campagne)).role).toBe("resp_field_hospital");
    const refus = await base().patch("/api/hospitals/H4").set(as(campagne)).send({ staff: 572 }).expect(403);
    expect(refus.body.message).toContain("passez à elle dans votre espace");
  });

  it("deux abris : la session n'agit que sur celui où elle est passée", async () => {
    const { user } = await create(["resp_shelter"], { shelter: "AB-01", second: { role: "resp_shelter", id: "AB-02" } });
    expect(users.holdersOf("shelter", "AB-02")).toContain(user.matricule);
    expect(users.listResponsibles().filter((r) => r.matricule === user.matricule).map((r) => r.entityId)).toEqual(["AB-01", "AB-02"]);

    const premier = await dev(user.matricule, "resp_shelter");
    const note = (token: string, id: string, status: number) => base().patch(`/api/shelters/${id}`).set(as(token)).send({ staff: 9 }).expect(status);
    await note(premier, "AB-01", 200);
    expect((await note(premier, "AB-02", 403)).body.message).toContain("passez à elle");
    const second = await goTo(premier, "resp_shelter", "AB-02");
    await note(second, "AB-02", 200);
    await note(second, "AB-01", 403);
    await goTo(premier, "resp_shelter", "AB-03", 403);

    // Le deuxième abri retiré, le jeton qui le nommait retombe sur le premier.
    await base().patch(`/api/iam/users/${user.id}`).set(as(await dev("h.alami", "admin"))).send({ assignments: { shelter: "AB-01" } }).expect(200);
    expect((await me(second)).scope).toEqual({ shelter: "AB-01" });
    await note(second, "AB-02", 403);
  });

  it("une morgue fixe et une morgue mobile, chacune avec son rôle", async () => {
    const { user } = await create(["resp_morgue", "resp_mobile_morgue"], { morgue: "M3", second: { role: "resp_mobile_morgue", id: "MM1" } });
    expect((await me(await dev(user.matricule, "resp_mobile_morgue"))).scope).toMatchObject({ morgue: "MM1" });
    // L'inverse est refusé : une morgue fixe ne se confie pas à un responsable de morgue mobile.
    await create(["resp_morgue", "resp_mobile_morgue"], { morgue: "MM1", second: { role: "resp_mobile_morgue", id: "M3" } }, 400);
    await create(["resp_morgue", "resp_mobile_morgue"], { morgue: "M3" }, 400);
  });

  it("refuse ce qui n'a pas de sens, sans toucher au compte", async () => {
    await create(["resp_shelter"], { shelter: "AB-01", second: { role: "resp_shelter", id: "AB-01" } }, 400);
    await create(["resp_shelter"], { shelter: "AB-01", second: { role: "resp_shelter", id: "AB-999" } }, 400);
    await create(["resp_shelter"], { shelter: "AB-01", second: { role: "resp_unit", id: "U2" } }, 400);
    await create(["resp_shelter", "resp_unit"], { shelter: "AB-01", unit: "U2", second: { role: "resp_shelter", id: "AB-02" } }, 400);
    // Un Administrateur ne cumule toujours pas une fonction de PC avec une autre.
    await create(["pct_chef", "resp_unit"], { unit: "U2" }, 400);

    const { user } = await create(["resp_shelter"], { shelter: "AB-01" });
    await base().patch(`/api/iam/users/${user.id}`).set(as(await dev("h.alami", "admin"))).send({ roles: ["resp_unit"], assignments: { shelter: "AB-01" } }).expect(400);
    expect(users.list().find((u) => u.id === user.id)).toMatchObject({ roles: ["resp_shelter"], assignments: { shelter: "AB-01" } });
  });
});
