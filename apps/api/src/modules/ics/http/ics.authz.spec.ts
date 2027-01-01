// ============================================================================
// IRIS — formulaires ICS via HTTP : qui lit, qui rédige, et quels incidents
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

describe("Formulaires ICS — droits, portée et gestes via HTTP", () => {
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
  // Données du seed (les tests n'héritent pas du dev-store) : l'équipe opérations
  // `y.tazi` est un poste déployable, qu'on déploie sur le séisme d'Al Haouz.
  const SEISME = "INC-2616";
  const CRUES = "INC-2617";
  const bleue = () => auth("pct_operations", "y.tazi");
  const ids = (body: { forms: { id: string }[] }) => body.forms.map((f) => f.id);
  const ouvrir = async (who: Record<string, string>, incidentId = SEISME, kind = "202") =>
    (await base().post("/api/ics").set(who).send({ kind, incidentId }).expect(201)).body.forms
      .map((f: { id: string }) => f.id)
      .sort((a: string, b: string) => Number(a.slice(3)) - Number(b.slice(3)))
      .at(-1) as string;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    await base().post(`/api/incidents/${SEISME}/deployments`).set(await auth("superadmin", "m.zraib")).send({ matricule: "y.tazi" }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401", async () => {
    await base().get("/api/ics").expect(401);
    await base().post("/api/ics").send({ kind: "201", incidentId: SEISME }).expect(401);
  });

  it("lecture : administration et cellules de conduite ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "wali", "pco_secretariat", "pco_operations", "pct_chef", "pct_operations", "pct_securite", "far_planification"]) {
      const res = await base().get("/api/ics").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.forms)).toBe(true);
    }
    for (const role of ["pco_communication", "strategic", "pco_logistique", "resp_unit", "resp_hospital", "place_arme"]) {
      await base().get("/api/ics").set(await auth(role)).expect(403);
    }
  });

  it("les droits du compte sont dits avec les formulaires", async () => {
    expect((await base().get("/api/ics").set(await auth("pct_securite"))).body).toMatchObject({ canCreate: false, canEdit: false, canDelete: false });
    expect((await base().get("/api/ics").set(await auth("pct_chef"))).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: false });
    expect((await base().get("/api/ics").set(await bleue())).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: false });
    expect((await base().get("/api/ics").set(await auth("superadmin"))).body).toMatchObject({ canCreate: true, canEdit: true, canDelete: true });
  });

  it("portée : l'administration voit tout, un poste déployé son opération, un poste non déployé rien", async () => {
    const admin = (await base().get("/api/ics").set(await auth("admin")).expect(200)).body;
    expect(ids(admin)).toEqual(expect.arrayContaining(["FI-1", "FI-2", "FI-8"]));
    expect(admin.forms.find((f: { id: string }) => f.id === "FI-1")).toMatchObject({ kind: "201", incidentId: SEISME, status: "approved" });
    expect(admin.forms.some((f: object) => "seeded" in f)).toBe(false);
    const autre = await ouvrir(await auth("superadmin"), CRUES, "209");
    const deploye = (await base().get("/api/ics").set(await bleue()).expect(200)).body;
    expect(deploye.forms.every((f: { incidentId: string }) => f.incidentId === SEISME)).toBe(true);
    expect(ids(deploye)).not.toContain(autre);
    expect((await base().get("/api/ics").set(await auth("pct_operations", "t-non-deploye")).expect(200)).body.forms).toEqual([]);
    // Hors de portée, le formulaire et l'incident sont « introuvables ».
    await base().patch(`/api/ics/${autre}`).set(await bleue()).send({ period: "J1" }).expect(404);
    await base().post("/api/ics").set(await bleue()).send({ kind: "201", incidentId: CRUES }).expect(404);
    await base().post("/api/ics").set(await auth("pct_operations", "t-non-deploye")).send({ kind: "201", incidentId: SEISME }).expect(404);
    await base().post("/api/ics").set(await auth("superadmin")).send({ kind: "201", incidentId: "INC-999999" }).expect(404);
  });

  it("ouvrir : l'équipe opérations oui, les lecteurs non ; l'auteur est le compte, pas le corps", async () => {
    for (const role of ["admin", "pct_securite"]) {
      await base().post("/api/ics").set(await auth(role)).send({ kind: "201", incidentId: SEISME }).expect(403);
    }
    const res = await base()
      .post("/api/ics")
      .set(await bleue())
      .send({ kind: "214", incidentId: SEISME, period: "J0", sections: { unit: "PMA Amizmiz" } })
      .expect(201);
    const f = res.body.forms.find((x: { kind: string; sections: { unit: string } }) => x.kind === "214" && x.sections.unit === "PMA Amizmiz");
    expect(f).toMatchObject({ incidentId: SEISME, period: "J0", status: "draft", approved: null, by: "y.tazi", sections: { unit: "PMA Amizmiz", activities: "" } });
    expect(f.id).toMatch(/^FI-\d+$/);
    await base().post("/api/ics").set(await bleue()).send({ kind: "214", incidentId: SEISME, by: "Col. X" }).expect(400);
    await base().post("/api/ics").set(await bleue()).send({ kind: "214", incidentId: SEISME, sections: { safety: "x" } }).expect(400);
    await base().post("/api/ics").set(await bleue()).send({ kind: "215", incidentId: SEISME }).expect(400);
    await base().post("/api/ics").set(await bleue()).send({ kind: "214", incidentId: "" }).expect(400);
    await base().post("/api/ics").set(await bleue()).send({ kind: "214", incidentId: SEISME, sections: "texte" }).expect(400);
  });

  it("rédiger et faire approuver : ics:update ; un formulaire approuvé est figé", async () => {
    const id = await ouvrir(await bleue());
    await base().patch(`/api/ics/${id}`).set(await auth("pct_securite")).send({ sections: { safety: "x" } }).expect(403);
    const ed = await base().patch(`/api/ics/${id}`).set(await bleue()).send({ sections: { safety: "Casque obligatoire" } }).expect(200);
    expect(ed.body.forms.find((f: { id: string }) => f.id === id).sections.safety).toBe("Casque obligatoire");
    await base().post(`/api/ics/${id}/status`).set(await auth("pct_securite")).send({ status: "review" }).expect(403);
    await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "approved" }).expect(409);
    await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "review" }).expect(200);
    // Celui qui a soumis n'approuve pas ; un autre le renvoie avec sa raison, ou l'approuve.
    const chef = await auth("superadmin", "m.zraib");
    await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "approved" }).expect(409);
    await base().post(`/api/ics/${id}/status`).set(chef).send({ status: "draft" }).expect(400);
    await base().post(`/api/ics/${id}/status`).set(chef).send({ status: "draft", note: "Météo à compléter" }).expect(200);
    expect(app.get(NoticesService).listFor("y.tazi")[0]).toMatchObject({ kind: "ics", step: "returned", formId: id, note: "Météo à compléter" });
    await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "review" }).expect(200);
    const ok = await base().post(`/api/ics/${id}/status`).set(chef).send({ status: "approved" }).expect(200);
    expect(ok.body.forms.find((f: { id: string }) => f.id === id)).toMatchObject({ status: "approved", approved: { by: "m.zraib" } });
    await base().patch(`/api/ics/${id}`).set(await bleue()).send({ sections: { safety: "y" } }).expect(409);
    await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "signed" }).expect(400);
    await base().post("/api/ics/FI-999999/status").set(await bleue()).send({ status: "review" }).expect(404);
    const rouvert = await base().post(`/api/ics/${id}/status`).set(await bleue()).send({ status: "review" }).expect(200);
    expect(rouvert.body.forms.find((f: { id: string }) => f.id === id)).toMatchObject({ status: "review", approved: null });
  });

  it("retirer un formulaire : le Super Administrateur seul", async () => {
    const id = await ouvrir(await bleue());
    for (const role of ["admin", "pct_chef"]) {
      await base().delete(`/api/ics/${id}`).set(await auth(role)).expect(403);
    }
    await base().delete(`/api/ics/${id}`).set(await bleue()).expect(403);
    const res = await base().delete(`/api/ics/${id}`).set(await auth("superadmin")).expect(200);
    expect(ids(res.body)).not.toContain(id);
    await base().delete(`/api/ics/${id}`).set(await auth("superadmin")).expect(404);
  });

  it("un incident supprimé emporte ses formulaires", async () => {
    const su = await auth("superadmin");
    const inc = await base()
      .post("/api/incidents")
      .set(su)
      .send({ titre: "Essai — formulaires ICS", type: "industrial", region: "Souss-Massa", sev: "low", st: "open", x: 40, y: 40, ll: [-9.6, 30.42] })
      .expect(201);
    const id = await ouvrir(su, inc.body.id as string, "201");
    await base().delete(`/api/incidents/${inc.body.id}`).set(su).expect(200);
    expect(ids((await base().get("/api/ics").set(su).expect(200)).body)).not.toContain(id);
  });

  it("le catalogue ne porte plus de formulaires ICS", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(res.body).not.toHaveProperty("ics");
  });
});
