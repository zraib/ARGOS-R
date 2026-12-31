// ============================================================================
// IRIS — triage via HTTP : qui lit, qui enregistre, qui fait avancer
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

describe("Triage — droits et gestes via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  /** Les équipes de démonstration de l'opération INC-2616 ; les autres rôles, un compte sans affectation. */
  const EQUIPE: Record<string, string> = { pct_operations: "z.lahlou", pct_chef: "m.kettani", far_operations: "b.haddad", resp_field_hospital: "n.zerouali", resp_hospital: "s.moutaouakil" };
  const auth = async (role: string, username = EQUIPE[role] ?? `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  interface Fiche { id: string; tag: string; stage: string; pointId: string; gestures: string[]; bed?: { id: string; state: string }; military?: boolean; destination: string; refusals?: { reason: string }[] }
  const fiche = (body: { victims: Fiche[] }, id: string) => body.victims.find((v) => v.id === id)!;
  const hôpital = async (id: string) => ((await base().get("/api/hospitals").set(await auth("admin")).expect(200)).body as { id: string; occ: number; reserved?: number }[]).find((h) => h.id === id)!;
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

  it("le tableau dit ce que le compte peut faire, et ne montre que ses opérations", async () => {
    const lu = async (role: string, who?: string) => (await base().get("/api/triage").set(await auth(role, who)).expect(200)).body;
    expect(await lu("pct_chef")).toMatchObject({ opensFor: [], canDelete: false });
    const ops = await lu("pct_operations");
    expect(ops).toMatchObject({ opensFor: [{ kind: "incident", id: "INC-2616" }], canDelete: false });
    expect(new Set(ops.points.map((p: { incidentId: string }) => p.incidentId))).toEqual(new Set(["INC-2616"]));
    // Le PC FAR conduit aussi les crues de l'Ourika : il lit les deux tris.
    expect(new Set((await lu("far_operations")).points.map((p: { incidentId: string }) => p.incidentId))).toEqual(new Set(["INC-2616", "INC-2617"]));
    expect(await lu("resp_field_hospital")).toMatchObject({ opensFor: [{ kind: "field_hospital", id: "FH-1" }] });
    expect((await lu("superadmin")).canDelete).toBe(true);
    // Un responsable sans entité ne tient rien.
    expect(await lu("resp_field_hospital", "t-sans-entite")).toMatchObject({ opensFor: [] });
  });

  it("enregistrer : l'équipe opérations oui, les lecteurs non ; l'auteur est le compte, pas le corps", async () => {
    const pointId = await ouvrir("PMA Essai — enregistrement");
    for (const role of ["admin", "pct_chef", "resp_morgue"]) {
      await base().post("/api/triage/points").set(await auth(role)).send({ name: "PMA Interdit" }).expect(403);
      await base().post("/api/triage/victims").set(await auth(role)).send({ tag: étiquette(), color: "red", pointId }).expect(403);
    }
    const tag = étiquette();
    const res = await base().post("/api/triage/victims").set(await auth("pct_operations")).send({ tag, color: "yellow", pointId }).expect(201);
    const fiche = res.body.victims.find((v: { tag: string }) => v.tag === tag);
    expect(fiche).toMatchObject({ tag, color: "yellow", pointId, stage: "site", destination: "" });
    expect(fiche.id).toMatch(/^TV-\d+$/);
    expect(fiche.history[0]).toMatchObject({ kind: "tagged", by: "z.lahlou" });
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

  it("l'évacuation : le directeur de l'hôpital réserve le lit, l'équipe fait partir, l'hôpital confirme l'arrivée", async () => {
    const pointId = await ouvrir("PMA Essai — parcours");
    const id = await enregistrer(pointId, "yellow");
    const ops = await auth("pct_operations");
    const directeur = await auth("resp_hospital");
    await base().post(`/api/triage/victims/${id}/retriage`).set(await auth("pct_chef")).send({ color: "red" }).expect(403);
    const r = await base().post(`/api/triage/victims/${id}/retriage`).set(ops).send({ color: "red", note: "Détresse respiratoire.", specialty: "rea" }).expect(200);
    expect(fiche(r.body, id)).toMatchObject({ color: "red", note: "Détresse respiratoire.", specialty: "rea" });
    await base().post(`/api/triage/victims/${id}/move`).set(ops).send({ move: "depart" }).expect(409);

    const choix = await base().get(`/api/triage/victims/${id}/beds`).set(ops).expect(200);
    expect(choix.body[0]).toMatchObject({ kind: "hospital", specialty: "yes" });
    expect(choix.body[0].icuFree).toBeGreaterThan(0);
    await base().get(`/api/triage/victims/${id}/beds`).set(await auth("pct_chef")).expect(403);

    const avant = await hôpital("H2");
    const demandé = await base().post(`/api/triage/victims/${id}/bed`).set(ops).send({ kind: "hospital", id: "H2" }).expect(200);
    expect(fiche(demandé.body, id).bed).toMatchObject({ id: "H2", state: "asked" });
    const sonne = (matricule: string) => app.get(NoticesService).listFor(matricule).find((x) => x.kind === "bed");
    expect(sonne("s.moutaouakil")).toMatchObject({ step: "asked", victimId: id, specialty: "rea" });
    // Ni l'équipe qui demande, ni un autre hôpital ne répond à sa place.
    await base().post(`/api/triage/victims/${id}/bed/answer`).set(ops).send({ accept: true }).expect(403);
    await base().post(`/api/triage/victims/${id}/bed/answer`).set(await auth("resp_field_hospital")).send({ accept: true }).expect(403);
    await base().post(`/api/triage/victims/${id}/bed/answer`).set(directeur).send({ accept: false }).expect(400);
    await base().post(`/api/triage/victims/${id}/bed/answer`).set(directeur).send({ accept: true }).expect(200);
    expect(await hôpital("H2")).toMatchObject({ occ: avant.occ, reserved: (avant.reserved ?? 0) + 1 });
    expect(sonne("z.lahlou")).toMatchObject({ step: "accepted", victimId: id });

    await base().post(`/api/triage/victims/${id}/move`).set(directeur).send({ move: "depart" }).expect(403);
    await base().post(`/api/triage/victims/${id}/move`).set(ops).send({ move: "depart" }).expect(200);
    const admise = await base().post(`/api/triage/victims/${id}/move`).set(directeur).send({ move: "arrive" }).expect(200);
    expect(fiche(admise.body, id)).toMatchObject({ stage: "hospital", gestures: ["entrust"] });
    expect((await hôpital("H2")).occ).toBe(avant.occ + 1);
    expect((await hôpital("H2")).reserved ?? 0).toBe(avant.reserved ?? 0);
    await base().post(`/api/triage/victims/${id}/retriage`).set(ops).send({ color: "yellow" }).expect(409);
    await base().post(`/api/triage/victims/${id}/move`).set(ops).send({ move: "morgue" }).expect(400);
    await base().post("/api/triage/victims/TV-999999/move").set(ops).send({ move: "release" }).expect(404);
  });

  it("là où personne ne répond dans IRIS, le lit est réservé tout de suite ; annuler le rend", async () => {
    const id = await enregistrer(await ouvrir("PMA Essai — sans compte"), "yellow");
    const ops = await auth("pct_operations");
    const avant = (await hôpital("HC072")).reserved ?? 0;
    const res = await base().post(`/api/triage/victims/${id}/bed`).set(ops).send({ kind: "hospital", id: "HC072" }).expect(200);
    expect(fiche(res.body, id).bed).toMatchObject({ state: "reserved" });
    expect((await hôpital("HC072")).reserved).toBe(avant + 1);
    await base().delete(`/api/triage/victims/${id}/bed`).set(ops).expect(200);
    expect((await hôpital("HC072")).reserved ?? 0).toBe(avant);
    await base().post(`/api/triage/victims/${id}/bed`).set(ops).send({ kind: "hospital", id: "H-inconnu" }).expect(404);
    await base().post(`/api/triage/victims/${id}/bed`).set(ops).send({ kind: "clinic", id: "H2" }).expect(400);
  });

  it("le responsable de l'hôpital de campagne tient seul le tri de son entrée", async () => {
    const hmc = await auth("resp_field_hospital");
    const ouvert = await base().post("/api/triage/points").set(hmc).send({ name: "Entrée — essai" }).expect(201);
    const point = ouvert.body.points.find((p: { name: string }) => p.name === "Entrée — essai");
    expect(point).toMatchObject({ fieldHospitalId: "FH-1", canKeep: true });
    await base().post("/api/triage/points").set(hmc).send({ name: "Ailleurs", incidentId: "INC-2616" }).expect(403);
    const tag = étiquette();
    const saisie = await base().post("/api/triage/victims").set(hmc).send({ tag, color: "yellow", pointId: point.id }).expect(201);
    const id = saisie.body.victims.find((v: Fiche) => v.tag === tag).id;
    await base().post(`/api/triage/victims/${id}/move`).set(hmc).send({ move: "admit" }).expect(200);
    const choix = await base().get(`/api/triage/victims/${id}/beds`).set(hmc).expect(200);
    expect(choix.body[0]).toMatchObject({ id: "H4", attached: true });
  });

  it("un compte civil suit les victimes sans lire qui est militaire ni le nom des hôpitaux militaires", async () => {
    const lu = (await base().get("/api/triage").set(await auth("pco_operations", "o.chraibi")).expect(200)).body as { victims: Fiche[] };
    expect(lu.victims.length).toBeGreaterThan(0);
    expect(lu.victims.some((v) => "military" in v)).toBe(false);
    expect(JSON.stringify(lu)).not.toContain("Hôpital Militaire");
    const militaires = (await base().get("/api/triage").set(await auth("pct_operations")).expect(200)).body as { victims: Fiche[] };
    expect(militaires.victims.some((v) => v.military)).toBe(true);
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
