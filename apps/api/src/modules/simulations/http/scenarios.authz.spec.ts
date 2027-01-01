// ============================================================================
// IRIS — registre des scénarios via HTTP : qui lit, qui joue, qui conclut
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

describe("Scénarios — droits et gestes via HTTP", () => {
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

  const contenu = {
    name: "Crue de l'oued Tensift",
    hazard: "flood",
    place: { label: "Pont de Chichaoua", ll: [-8.76, 31.54] },
    params: { source: "river", flow: 650, durationH: 8, horizonH: 10 },
    toll: { injured: 80, urgent: 10, dead: 5, sheltered: 1_200, units: 4 },
  };
  const dernier = (body: { scenarios: { id: string }[] }) => [...body.scenarios].map((s) => s.id).sort().at(-1) as string;
  const lu = (body: { scenarios: Record<string, unknown>[] }, id: string) => body.scenarios.find((s) => s.id === id);

  const inscrire = async (role = "far_planification") => dernier((await base().post("/api/scenarios").set(await auth(role)).send(contenu).expect(201)).body);

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    const users = app.get(UsersService);
    users.create("superadmin", "test", { matricule: "w.essai-sim", nom: "Sud", roles: ["wali"], assignments: { region: "Dakhla-Oued Ed-Dahab" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401", async () => {
    await base().get("/api/scenarios").expect(401);
    await base().post("/api/scenarios").send(contenu).expect(401);
  });

  it("lecture : le commandement et ses collaborateurs civils ; les responsables d'entité reçoivent 403", async () => {
    for (const role of ["admin", "coia", "strategic", "interieur", "wali", "pct_chef", "pco_technique", "far_logistique"]) {
      const res = await base().get("/api/scenarios").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.scenarios)).toBe(true);
    }
    for (const role of ["resp_shelter", "resp_morgue", "resp_unit", "resp_hospital", "resp_equipment"]) {
      await base().get("/api/scenarios").set(await auth(role)).expect(403);
    }
  });

  it("le registre dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/scenarios").set(await auth("far_logistique"))).body).toMatchObject({ canCreate: false, canDelete: false });
    expect((await base().get("/api/scenarios").set(await auth("far_planification"))).body).toMatchObject({ canCreate: true, canDelete: false });
    expect((await base().get("/api/scenarios").set(await auth("superadmin"))).body).toMatchObject({ canCreate: true, canDelete: true });
  });

  it("inscrire revient à ceux qui préparent la décision", async () => {
    await base().post("/api/scenarios").set(await auth("far_planification")).send(contenu).expect(201);
    await base().post("/api/scenarios").set(await auth("pco_technique")).send(contenu).expect(201);
    await base().post("/api/scenarios").set(await auth("far_logistique")).send(contenu).expect(403);
    await base().post("/api/scenarios").set(await auth("pct_logistique")).send(contenu).expect(403);
  });

  it("la province et la région se déduisent du point", async () => {
    const id = await inscrire();
    const res = await base().get("/api/scenarios").set(await auth("coia")).expect(200);
    expect(lu(res.body, id)).toMatchObject({ place: { province: "Chichaoua", region: "Marrakech-Safi" } });
  });

  it("un paramètre manquant pour l'aléa : 400", async () => {
    await base()
      .post("/api/scenarios")
      .set(await auth("far_planification"))
      .send({ ...contenu, params: { source: "river" } })
      .expect(400);
  });

  it("un compte de région ne joue que sa région", async () => {
    const head = await auth("wali", "w.essai-sim");
    await base().post("/api/scenarios").set(head).send(contenu).expect(403);
  });

  it("le résultat, puis la leçon : le scénario passe calculé, puis exploité", async () => {
    const id = await inscrire();
    const head = await auth("far_planification");
    const result = {
      model: "inertial",
      figures: [
        { key: "flooded_km2", value: 12.5, unit: "km2" },
        { key: "peak_flow", value: 650, unit: "m3s" },
      ],
      reached: [{ kind: "city", id: "chichaoua", name: "Chichaoua", minutes: 120, value: 1.2, unit: "m" }],
      zones: [{ key: "flooded", ring: [[-8.76, 31.54], [-8.75, 31.54], [-8.75, 31.55]], km2: 12.5 }],
      exposed: 18_000,
    };
    // Une unité hors de la liste : le contrat la refuse avant le domaine.
    await base().post(`/api/scenarios/${id}/result`).set(head).send({ ...result, figures: [{ key: "flooded_km2", value: 12.5, unit: "km²" }] }).expect(400);
    const computed = await base().post(`/api/scenarios/${id}/result`).set(head).send(result).expect(200);
    expect(lu(computed.body, id)).toMatchObject({ status: "computed", result: { model: "inertial" } });
    const used = await base().post(`/api/scenarios/${id}/lesson`).set(head).send({ text: "Les gués ferment trop tard : une heure de marge à prendre." }).expect(200);
    expect(lu(used.body, id)).toMatchObject({ status: "used" });
  });

  it("une leçon sans résultat : 409", async () => {
    const id = await inscrire();
    await base().post(`/api/scenarios/${id}/lesson`).set(await auth("far_planification")).send({ text: "Rien à dire." }).expect(409);
  });

  it("chaque fiche porte son épreuve des moyens, recalculée à la lecture", async () => {
    const id = await inscrire();
    const res = await base().get("/api/scenarios").set(await auth("coia")).expect(200);
    const trial = lu(res.body, id)?.trial as { lines: { key: string; need: number }[]; unread: string[] };
    expect(trial.lines.map((l) => l.key)).toEqual(["beds", "intensive", "morgue", "shelter", "units"]);
    expect(trial.lines.find((l) => l.key === "shelter")).toMatchObject({ need: 1_200 });
    expect(trial.unread).toEqual([]);
  });

  // Tout compte qui lit les scénarios lit aussi les quatre registres de moyens :
  // `unread` ne se remplit que sur une station dont l'Administration a fermé
  // un module (le cas est couvert par le test du domaine).
  it("chaque compte qui lit le registre lit l'épreuve entière", async () => {
    const id = await inscrire();
    for (const role of ["wali", "pco_communication", "pct_securite"]) {
      const res = await base().get("/api/scenarios").set(await auth(role)).expect(200);
      expect(lu(res.body, id)?.trial).toMatchObject({ unread: [] });
    }
  });

  // ADR 0041 : un compte civil ne voit rien des moyens militaires que le PC FAR n'a pas partagés.
  it("un compte civil ne lit rien des moyens militaires : ni dans ce qu'un calcul a atteint, ni dans un texte, ni dans l'épreuve", async () => {
    const id = await inscrire();
    const head = await auth("far_planification");
    const result = {
      model: "inertial",
      figures: [{ key: "flooded_km2", value: 12.5, unit: "km2" }],
      reached: [
        { kind: "hospital", id: "h:H4", name: "Hôpital Militaire Avicenne, Marrakech", minutes: 30 },
        { kind: "hospital", id: "h:HC072", name: "CHU Mohammed VI — Hôpital Arrazi, Marrakech", minutes: 45 },
        // Un résultat enregistré avant que l'identifiant soit celui de la fiche : il se juge sur son nom.
        { kind: "hospital", id: "h:Hôpital Militaire Avicenne", name: "Hôpital Militaire Avicenne", minutes: 50 },
        { kind: "hospital", id: "h:Clinique du pont", name: "Clinique du pont", minutes: 55 },
        { kind: "city", id: "c:Chichaoua", name: "Chichaoua", minutes: 120 },
      ],
      zones: [],
      exposed: null,
    };
    await base().post(`/api/scenarios/${id}/result`).set(head).send(result).expect(200);
    await base().post(`/api/scenarios/${id}/lesson`).set(head).send({ text: "Renforcer l'Hôpital Militaire Avicenne avant la crue." }).expect(200);

    type Lu = { result: { reached: { id: string }[] }; lesson: { text: string }; trial: { lines: { key: string; country: number; counted: number }[] } };
    const fiche = async (role: string) => lu((await base().get("/api/scenarios").set(await auth(role)).expect(200)).body, id) as unknown as Lu;
    const beds = (f: Lu) => f.trial.lines.find((l) => l.key === "beds")!;

    const militaire = await fiche("coia");
    expect(militaire.result.reached.map((r) => r.id)).toEqual(["h:H4", "h:HC072", "h:Hôpital Militaire Avicenne", "h:Clinique du pont", "c:Chichaoua"]);
    expect(militaire.lesson.text).toContain("Hôpital Militaire Avicenne");

    for (const role of ["wali", "interieur", "pco_technique"]) {
      const civil = await fiche(role);
      expect(civil.result.reached.map((r) => r.id)).toEqual(["h:HC072", "h:Clinique du pont", "c:Chichaoua"]);
      expect(JSON.stringify(civil)).not.toContain("Militaire Avicenne");
      expect(civil.lesson.text).toBe("Renforcer l'Moyen militaire avant la crue.");
      // L'épreuve d'un civil ne compte que les établissements qu'il voit.
      expect(beds(civil).counted).toBeLessThan(beds(militaire).counted);
      expect(beds(civil).country).toBeLessThan(beds(militaire).country);
    }
  });

  it("archiver : `scenarios:update` ; retirer : le seul Super Administrateur", async () => {
    const id = await inscrire();
    await base().post(`/api/scenarios/${id}/status`).set(await auth("far_logistique")).send({ status: "archived" }).expect(403);
    await base().post(`/api/scenarios/${id}/status`).set(await auth("far_planification")).send({ status: "archived" }).expect(200);
    await base().delete(`/api/scenarios/${id}`).set(await auth("coia")).expect(403);
    await base().delete(`/api/scenarios/${id}`).set(await auth("superadmin")).expect(200);
    const res = await base().get("/api/scenarios").set(await auth("coia")).expect(200);
    expect(lu(res.body, id)).toBeUndefined();
  });

  it("un scénario inconnu : 404", async () => {
    await base().post("/api/scenarios/SIM-999/lesson").set(await auth("far_planification")).send({ text: "Rien." }).expect(404);
  });

  it("un champ que le contrat ne connaît pas : 400", async () => {
    await base()
      .post("/api/scenarios")
      .set(await auth("far_planification"))
      .send({ ...contenu, probabilite: 82 })
      .expect(400);
  });
});
