// ============================================================================
// IRIS — relevé des dommages via HTTP : qui lit, qui évalue, qui retire
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { LEGACY_ROLE_MAP, roleHasPermission } from "@/shared/permissions";

describe("Dommages — droits et gestes via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const WHO: Record<string, string> = { resp_unit: "s.bennani" };
  const auth = async (role: string, username = WHO[role] ?? `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const fiche = { incidentId: "INC-2616", kind: "public", ll: [-8.24, 31.22], building: "École primaire", zone: "Amizmiz", grade: 3, habitability: "restricted", note: "Deux classes condamnées." };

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

  it("sans session : 401", async () => {
    await base().get("/api/damage").expect(401);
    await base().post("/api/damage").send(fiche).expect(401);
  });

  it("lecture : le commandement et les agents sur le terrain ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "pct_chef", "pct_operations", "pco_technique", "pct_logistique", "wali", "resp_unit"]) {
      const res = await base().get("/api/damage").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.assessments)).toBe(true);
    }
    for (const role of ["strategic", "pco_communication", "resp_hospital", "resp_shelter"]) {
      await base().get("/api/damage").set(await auth(role)).expect(403);
    }
  });

  it("le relevé dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/damage").set(await auth("pct_chef"))).body).toMatchObject({ canRecord: false, canReassess: false, canDelete: false });
    expect((await base().get("/api/damage").set(await auth("resp_unit"))).body).toMatchObject({ canRecord: true, canReassess: true, canDelete: false });
    expect((await base().get("/api/damage").set(await auth("superadmin"))).body).toMatchObject({ canRecord: true, canReassess: true, canDelete: true });
  });

  it("l'ancien rôle agent de terrain est repris en resp_unit, qui évalue", () => {
    expect(LEGACY_ROLE_MAP.field_agent).toBe("resp_unit");
    for (const p of ["damage:view", "damage:create", "damage:update"] as const) expect(roleHasPermission("resp_unit", p)).toBe(true);
    expect(roleHasPermission("resp_unit", "damage:delete")).toBe(false);
  });

  it("ouvrir une fiche : l'agent oui, le commandement en lecture non ; l'évaluateur est le compte, pas le corps", async () => {
    for (const role of ["admin", "pct_chef", "pco_operations"]) {
      await base().post("/api/damage").set(await auth(role)).send(fiche).expect(403);
    }
    const res = await base().post("/api/damage").set(await auth("resp_unit")).send(fiche).expect(201);
    expect(res.body.assessments[0]).toMatchObject({ ...fiche, assessor: "s.bennani", history: [] });
    expect(res.body.assessments[0].id).toMatch(/^EV-\d+$/);
    // Un champ de plus (évaluateur revendiqué) est refusé par la validation.
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, assessor: "Gén. X" }).expect(400);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, grade: 6 }).expect(400);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, habitability: "maybe" }).expect(400);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, grade: 5, habitability: "ok" }).expect(400);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, building: "  " }).expect(400);
  });

  it("réévaluer : damage:update ; l'évaluation précédente passe dans l'historique", async () => {
    const id = (await base().post("/api/damage").set(await auth("resp_unit")).send(fiche).expect(201)).body.assessments[0].id as string;
    await base().patch(`/api/damage/${id}`).set(await auth("pct_chef")).send({ grade: 4, habitability: "no" }).expect(403);
    const res = await base().patch(`/api/damage/${id}`).set(await auth("pct_operations", "z.lahlou")).send({ grade: 4, habitability: "no", note: "Après la réplique." }).expect(200);
    const d = res.body.assessments.find((x: { id: string }) => x.id === id);
    expect(d).toMatchObject({ grade: 4, habitability: "no", assessor: "z.lahlou", building: fiche.building });
    expect(d.history).toEqual([expect.objectContaining({ grade: 3, habitability: "restricted", note: fiche.note })]);
    // Le bâtiment et le lieu ne se changent pas par une réévaluation.
    await base().patch(`/api/damage/${id}`).set(await auth("resp_unit")).send({ grade: 4, habitability: "no", building: "Autre" }).expect(400);
    await base().patch("/api/damage/EV-999999").set(await auth("resp_unit")).send({ grade: 2, habitability: "ok" }).expect(404);
  });

  it("retirer une fiche : le Super Administrateur seul", async () => {
    const id = (await base().post("/api/damage").set(await auth("resp_unit")).send(fiche).expect(201)).body.assessments[0].id as string;
    for (const role of ["resp_unit", "admin", "pct_chef"]) {
      await base().delete(`/api/damage/${id}`).set(await auth(role)).expect(403);
    }
    const res = await base().delete(`/api/damage/${id}`).set(await auth("superadmin")).expect(200);
    expect(res.body.assessments.some((x: { id: string }) => x.id === id)).toBe(false);
    await base().delete(`/api/damage/${id}`).set(await auth("superadmin")).expect(404);
  });

  it("une fiche ne se lit pas hors de son opération, et se corrige sans toucher au constat", async () => {
    const open = await base().post("/api/damage").set(await auth("resp_unit")).send(fiche).expect(201);
    const id = open.body.assessments[0].id as string;
    // Un officier qu'aucun PC n'emploie ne voit aucune opération.
    expect((await base().get("/api/damage").set(await auth("pct_operations"))).body.assessments).toEqual([]);
    await base().put(`/api/damage/${id}/site`).set(await auth("pct_operations")).send({ zone: "Asni" }).expect(404);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, incidentId: "INC-0000" }).expect(404);
    await base().post("/api/damage").set(await auth("resp_unit")).send({ ...fiche, ll: [-8.24] }).expect(400);
    const res = await base().put(`/api/damage/${id}/site`).set(await auth("resp_unit")).send({ building: "Collège", ll: [-8.235, 31.215] }).expect(200);
    expect(res.body.assessments.find((x: { id: string }) => x.id === id)).toMatchObject({ building: "Collège", ll: [-8.235, 31.215], zone: fiche.zone, grade: 3, history: [] });
  });

  it("un pont coupé mène à un travail : la logistique le donne, tous ceux qui lisent le relevé le suivent", async () => {
    const pont = { ...fiche, kind: "road", building: "Pont de Tamri", grade: 4, habitability: "no" };
    const id = (await base().post("/api/damage").set(await auth("resp_unit")).send(pont).expect(201)).body.assessments[0].id as string;
    const work = { subject: "Poser un pont de secours", unitId: "U2", priority: "urgent", sla: new Date(Date.now() + 6 * 3_600_000).toISOString() };
    const repair = async (role: string, username?: string, body: object = work) => base().post(`/api/damage/${id}/repair`).set(await auth(role, username)).send(body);
    const read = async (role: string, username?: string) => (await base().get("/api/damage").set(await auth(role, username)).expect(200)).body.assessments.find((x: { id: string }) => x.id === id).repair;

    expect((await repair("pct_operations", "z.lahlou")).status).toBe(403);
    // Sans relevé à lire, une fiche n'existe pas.
    expect((await repair("resp_equipment", "e.saidi")).status).toBe(404);
    expect((await repair("far_logistique", "f.alaoui", { ...work, incidentId: "INC-2617" })).status).toBe(400);
    const res = await repair("far_logistique", "f.alaoui");
    expect(res.status).toBe(201);
    const given = res.body.assessments.find((x: { id: string }) => x.id === id).repair;
    expect(given).toMatchObject({ status: "approved", unitId: "U2", due: work.sla });
    const order = (await base().get(`/api/orders/${given.id}`).set(await auth("far_logistique", "f.alaoui")).expect(200)).body;
    expect(order).toMatchObject({ incidentId: fiche.incidentId, damageId: id });
    expect((await repair("far_logistique", "f.alaoui")).status).toBe(409);
    expect(await read("pct_operations", "z.lahlou")).toMatchObject({ id: given.id, unitId: "U2" });
    // Un collaborateur civil sait qu'un travail est en cours, pas quelle unité militaire le fait.
    expect(await read("pco_technique", "l.berrada")).toEqual({ id: given.id, status: "approved", at: given.at, due: work.sla });
  });

  it("le catalogue ne porte plus de relevé des dommages", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(res.body).not.toHaveProperty("damage");
  });
});
