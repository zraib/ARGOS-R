// ============================================================================
// IRIS — triage via HTTP : qui lit, qui enregistre, qui fait avancer
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

describe("Triage — droits et gestes via HTTP", () => {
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
  let n = 0;
  /** Une étiquette jamais prise par la démonstration ni par un autre test. */
  const étiquette = () => `ESSAI-${++n}`;
  /** Ouvre un point et rend son identifiant. */
  const ouvrir = async (name: string) => {
    const res = await base().post("/api/triage/points").set(await auth("pct_operations")).send({ name }).expect(201);
    return (res.body.points as { id: string; name: string }[]).find((p) => p.name === name)!.id;
  };
  /** Enregistre une victime et rend sa fiche. */
  const enregistrer = async (pointId: string, color = "red") => {
    const tag = étiquette();
    const res = await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag, color, pointId }).expect(201);
    return (res.body.victims as { id: string; tag: string }[]).find((v) => v.tag === tag)!.id;
  };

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
    await base().get("/api/triage").expect(401);
    await base().post("/api/triage/victims").send({ tag: "T-1", color: "red", pointId: "TP-1" }).expect(401);
  });

  it("lecture : le médical, ceux qui conduisent et les morgues ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "pco_operations", "pct_chef", "pct_operations", "pct_logistique", "resp_morgue", "resp_field_hospital", "resp_hospital"]) {
      const res = await base().get("/api/triage").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.points) && Array.isArray(res.body.victims)).toBe(true);
    }
    for (const role of ["pco_communication", "strategic", "pct_securite", "resp_unit", "resp_shelter"]) {
      await base().get("/api/triage").set(await auth(role)).expect(403);
    }
  });

  it("le tableau dit ce que le compte peut faire", async () => {
    expect((await base().get("/api/triage").set(await auth("pct_chef"))).body).toMatchObject({ canRecord: false, canUpdate: false, canDelete: false });
    expect((await base().get("/api/triage").set(await auth("pct_operations"))).body).toMatchObject({ canRecord: true, canUpdate: true, canDelete: false });
    expect((await base().get("/api/triage").set(await auth("superadmin"))).body).toMatchObject({ canRecord: true, canUpdate: true, canDelete: true });
  });

  it("enregistrer : l'équipe opérations oui, les lecteurs non ; l'auteur est le compte, pas le corps", async () => {
    const pointId = await ouvrir("PMA Essai — enregistrement");
    for (const role of ["admin", "pct_chef", "resp_morgue"]) {
      await base().post("/api/triage/points").set(await auth(role)).send({ name: "PMA Interdit" }).expect(403);
      await base().post("/api/triage/victims").set(await auth(role)).send({ tag: étiquette(), color: "red", pointId }).expect(403);
    }
    const tag = étiquette();
    const res = await base().post("/api/triage/victims").set(await auth("pct_operations", "m.bleue-essai")).send({ tag, color: "yellow", pointId }).expect(201);
    const fiche = res.body.victims.find((v: { tag: string }) => v.tag === tag);
    expect(fiche).toMatchObject({ tag, color: "yellow", pointId, stage: "site", destination: "" });
    expect(fiche.id).toMatch(/^TV-\d+$/);
    expect(fiche.history[0]).toMatchObject({ kind: "tagged", by: "m.bleue-essai" });
    // Même étiquette : 409 ; champ inconnu, catégorie inconnue, point inconnu : 400 et 404.
    await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag: tag.toLowerCase(), color: "red", pointId }).expect(409);
    await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag: étiquette(), color: "red", pointId, by: "Gén. X" }).expect(400);
    await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag: étiquette(), color: "blue", pointId }).expect(400);
    await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag: étiquette(), color: "red", pointId: "TP-999999" }).expect(404);
  });

  it("un point fermé n'enregistre plus ; il se rouvre ; un nom pris par un point ouvert est refusé", async () => {
    const pointId = await ouvrir("PMA Essai — fermeture");
    await base().post("/api/triage/points").set(await auth("pct_operations")).send({ name: "pma essai — FERMETURE" }).expect(409);
    await base().patch(`/api/triage/points/${pointId}`).set(await auth("pct_chef")).send({ open: false }).expect(403);
    const fermé = await base().patch(`/api/triage/points/${pointId}`).set(await auth("pct_operations")).send({ open: false }).expect(200);
    expect(fermé.body.points.find((p: { id: string }) => p.id === pointId)).toMatchObject({ open: false });
    await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag: étiquette(), color: "red", pointId }).expect(409);
    await base().patch(`/api/triage/points/${pointId}`).set(await auth("pct_operations")).send({ open: true, name: "PMA Essai — rouverte" }).expect(200);
    await enregistrer(pointId);
    await base().patch(`/api/triage/points/${pointId}`).set(await auth("pct_operations")).send({ open: "non" }).expect(400);
  });

  it("retrier et faire avancer : triage:update ; une évacuation demande une destination", async () => {
    const pointId = await ouvrir("PMA Essai — parcours");
    const id = await enregistrer(pointId, "yellow");
    await base().post(`/api/triage/victims/${id}/retriage`).set(await auth("pct_chef")).send({ color: "red" }).expect(403);
    const r = await base().post(`/api/triage/victims/${id}/retriage`).set(await auth("pct_operations")).send({ color: "red", note: "Détresse respiratoire." }).expect(200);
    expect(r.body.victims.find((v: { id: string }) => v.id === id)).toMatchObject({ color: "red", note: "Détresse respiratoire." });
    await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_chef")).send({ stage: "evacuating", destination: "HM Avicenne" }).expect(403);
    await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_operations")).send({ stage: "evacuating" }).expect(400);
    await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_operations")).send({ stage: "hospital" }).expect(409);
    await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_operations")).send({ stage: "evacuating", destination: "HM Avicenne" }).expect(200);
    const admise = await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_operations", "m.regul-essai")).send({ stage: "hospital" }).expect(200);
    const fiche = admise.body.victims.find((v: { id: string }) => v.id === id);
    expect(fiche).toMatchObject({ stage: "hospital", destination: "HM Avicenne" });
    expect(fiche.history.at(-1)).toMatchObject({ kind: "moved", stage: "hospital", by: "m.regul-essai" });
    await base().post(`/api/triage/victims/${id}/retriage`).set(await auth("pct_operations")).send({ color: "yellow" }).expect(409);
    await base().post(`/api/triage/victims/${id}/stage`).set(await auth("pct_operations")).send({ stage: "morgue" }).expect(400);
    await base().post("/api/triage/victims/TV-999999/stage").set(await auth("pct_operations")).send({ stage: "released" }).expect(404);
  });

  it("retirer une fiche ou un point vide : le Super Administrateur seul", async () => {
    const pointId = await ouvrir("PMA Essai — retrait");
    const id = await enregistrer(pointId);
    for (const role of ["pct_operations", "admin", "pct_chef"]) {
      await base().delete(`/api/triage/victims/${id}`).set(await auth(role)).expect(403);
      await base().delete(`/api/triage/points/${pointId}`).set(await auth(role)).expect(403);
    }
    await base().delete(`/api/triage/points/${pointId}`).set(await auth("superadmin")).expect(409);
    const res = await base().delete(`/api/triage/victims/${id}`).set(await auth("superadmin")).expect(200);
    expect(res.body.victims.some((v: { id: string }) => v.id === id)).toBe(false);
    await base().delete(`/api/triage/victims/${id}`).set(await auth("superadmin")).expect(404);
    const vide = await base().delete(`/api/triage/points/${pointId}`).set(await auth("superadmin")).expect(200);
    expect(vide.body.points.some((p: { id: string }) => p.id === pointId)).toBe(false);
  });

  it("le catalogue ne porte plus le triage", async () => {
    const res = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    for (const k of ["triageZones", "triageFlow", "victims"]) expect(res.body).not.toHaveProperty(k);
  });
});
