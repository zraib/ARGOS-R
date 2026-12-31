// ============================================================================
// IRIS — effacer une unité, un hôpital, un abri ou un site mortuaire via HTTP :
// qui le peut, et ce qui l'empêche (ADR 0032)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

describe("Effacer une entité — droits et gardes via HTTP", () => {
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
  const admin = () => auth("admin", "a.admin");
  const newUnit = async () =>
    ((await base().post("/api/units").set(await admin()).send({ nom: "Unité d'essai", ville: "Agadir", eff: 40, dispo: "standby", readiness: 50, x: 40, y: 40, ll: [-9.6, 30.42] }).expect(201)).body as { id: string }).id;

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

  it("sans session : 401 ; sans droit d'archiver : 403", async () => {
    await base().delete("/api/units/U2").expect(401);
    for (const role of ["pco_operations", "pct_logistique", "resp_unit"]) await base().delete("/api/units/U2").set(await auth(role)).expect(403);
    for (const role of ["pco_operations", "pct_logistique", "resp_hospital"]) await base().delete("/api/hospitals/H4").set(await auth(role)).expect(403);
    for (const role of ["pct_chef", "resp_shelter"]) await base().delete("/api/shelters/AB-01").set(await auth(role)).expect(403);
    for (const role of ["pct_chef", "resp_morgue"]) await base().delete("/api/morgues/M2").set(await auth(role)).expect(403);
    await base().delete("/api/units/U999").set(await admin()).expect(404);
  });

  it("une entité qui tient encore quelque chose n'est pas effacée, et la réponse dit quoi", async () => {
    const unit = await base().delete("/api/units/U2").set(await admin()).expect(409);
    expect(unit.body.message).toMatch(/^Retrait impossible : /);
    expect(unit.body.message).toMatch(/personnes et \d+ véhicules à muter ou retirer/);
    expect(unit.body.message).toMatch(/engagement sur INC-2616/);
    const hospital = await base().delete("/api/hospitals/H4").set(await admin()).expect(409);
    expect(hospital.body.message).toMatch(/lits occupés|personnes et/);
    await base().delete("/api/shelters/AB-01").set(await admin()).expect(409);
    await base().delete("/api/morgues/M2").set(await admin()).expect(409);
    // Rien n'est parti.
    await base().get("/api/units/U2/members").set(await admin()).expect(200);
  });

  it("une entité vide s'efface ; son numéro n'est jamais redonné", async () => {
    const id = await newUnit();
    // Une personne inscrite bloque, retirée elle ne bloque plus.
    await base().post(`/api/units/${id}/members`).set(await auth("pct_logistique")).send({ matricule: "ESSAI-1", nom: "Essai" }).expect(201);
    await base().delete(`/api/units/${id}`).set(await admin()).expect(409);
    const pe = ((await base().get(`/api/units/${id}/members`).set(await admin()).expect(200)).body as { members: { id: string }[] }).members[0].id;
    await base().delete(`/api/units/${id}/members/${pe}`).set(await auth("superadmin")).expect(200);
    expect((await base().delete(`/api/units/${id}`).set(await admin()).expect(200)).body).toEqual({ ok: true });
    await base().get(`/api/units/${id}/members`).set(await admin()).expect(404);
    const units = (await base().get("/api/units").set(await admin()).expect(200)).body as { id: string }[];
    expect(units.some((u) => u.id === id)).toBe(false);
    const next = await newUnit();
    expect(next).not.toBe(id);
    expect(Number(next.slice(1))).toBeGreaterThan(Number(id.slice(1)));
  });

  it("hôpital, abri et site mortuaire vides s'effacent aussi", async () => {
    const a = await admin();
    const h = (await base().post("/api/hospitals").set(a).send({ nom: "Hôpital d'essai", ville: "Agadir", kind: "civ", lits: 20, rea: 2, staff: 30, amb: 1, heli: 0, x: 40, y: 40, ll: [-9.6, 30.42] }).expect(201)).body as { id: string };
    expect((await base().delete(`/api/hospitals/${h.id}`).set(a).expect(200)).body).toEqual({ ok: true });
    await base().delete(`/api/hospitals/${h.id}`).set(a).expect(404);
    const s = (await base().post("/api/shelters").set(a).send({ nom: "Abri d'essai", ville: "Agadir", kind: "dur", building: "ecole", capacity: 80, ll: [-9.6, 30.42] }).expect(201)).body as { id: string };
    await base().delete(`/api/shelters/${s.id}`).set(a).expect(200);
    const m = (await base().post("/api/morgues").set(a).send({ nom: "Morgue d'essai", type: "temporary", region: "Souss-Massa", ville: "Agadir", capacity: 10, ll: [-9.6, 30.42] }).expect(201)).body as { id: string };
    await base().delete(`/api/morgues/${m.id}`).set(a).expect(200);
    await base().delete(`/api/morgues/${m.id}`).set(a).expect(404);
  });
});
