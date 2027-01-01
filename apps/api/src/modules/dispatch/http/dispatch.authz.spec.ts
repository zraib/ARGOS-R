// ============================================================================
// IRIS — file du répartiteur via HTTP : qui lit, qui inscrit, qui engage, et
// ce que devient un besoin quand son ordre tombe
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

interface Need {
  id: string;
  status: string;
  incidentId: string;
  served: { unitId: string; missionId: string } | null;
  history: { kind: string; cause?: string; note?: string }[];
}

describe("File du répartiteur — droits, portée et gestes via HTTP", () => {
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
  // `y.tazi` est un poste déployable, qu'on déploie sur le séisme d'Al Haouz ;
  // `s.bennani` répond pour l'unité U2. Le PC tactique DEMANDE un moyen ; c'est
  // la Cellule opérations du PC FAR activé sur le séisme (`b.haddad`) qui l'affecte.
  const SEISME = "INC-2616";
  const CRUES = "INC-2617";
  const bleue = () => auth("pct_operations", "y.tazi");
  const conduite = () => auth("far_operations", "b.haddad");
  const unite = () => auth("resp_unit", "s.bennani");
  const board = async (who: Record<string, string>) => (await base().get("/api/dispatch/needs").set(who).expect(200)).body as { needs: Need[] };
  const need = async (id: string) => (await board(await auth("superadmin"))).needs.find((n) => n.id === id) as Need;
  const inscrire = async (label: string) => {
    const res = await base().post("/api/dispatch/needs").set(await bleue()).send({ kind: "logistics", urgency: "high", label, incidentId: SEISME }).expect(201);
    return (res.body.needs as (Need & { label: string })[]).find((n) => n.label === label) as Need & { label: string; target: number[] };
  };
  /** En-tête de la Cellule opérations du PC FAR, lu une fois au démarrage. */
  let far: Record<string, string> = {};
  const servir = (id: string, unitId = "U2", reason = "Unité la plus proche") =>
    base().post(`/api/dispatch/needs/${id}/serve`).set(far).send({ unitId, reason, etaMin: 35 });

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    await base().post(`/api/incidents/${SEISME}/deployments`).set(await auth("superadmin", "m.zraib")).send({ matricule: "y.tazi" }).expect(201);
    far = await conduite();
    // Les unités de la démonstration servent déjà le séisme : relevées, elles sont libres de servir un besoin.
    const orders = (await base().get(`/api/missions?incidentId=${SEISME}&kind=order&openOnly=true`).set(far).expect(200)).body.missions as { id: string }[];
    for (const m of orders) await base().post(`/api/missions/${m.id}/cancel`).set(far).send({ reason: "Relève" }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401 ; l'ancienne file du domaine n'est plus servie", async () => {
    await base().get("/api/dispatch/needs").expect(401);
    await base().post("/api/dispatch/needs").send({}).expect(401);
    await base().get("/api/dispatch/queue").set(await auth("admin")).expect(404);
  });

  it("lecture : ceux qui conduisent et ceux qui soutiennent ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "coia", "strategic", "place_arme", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pct_chef", "pct_securite", "pct_operations", "pct_logistique", "far_chef", "far_operations", "far_logistique"]) {
      const res = await base().get("/api/dispatch/needs").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.needs)).toBe(true);
    }
    for (const role of ["interieur", "pco_technique", "pco_communication", "far_planification", "resp_unit", "resp_hospital"]) {
      await base().get("/api/dispatch/needs").set(await auth(role)).expect(403);
    }
  });

  it("les droits du compte sont dits avec la file", async () => {
    expect((await base().get("/api/dispatch/needs").set(await auth("admin"))).body).toMatchObject({ canCreate: false, canEdit: false, canEngage: false });
    expect((await base().get("/api/dispatch/needs").set(await bleue())).body).toMatchObject({ canCreate: true, canEdit: true, canEngage: false });
    expect((await base().get("/api/dispatch/needs").set(far)).body).toMatchObject({ canCreate: true, canEdit: true, canEngage: true });
    expect((await base().get("/api/dispatch/needs").set(await auth("pco_logistique", "k.filali"))).body).toMatchObject({ canCreate: true, canEdit: true, canEngage: false });
    expect((await base().get("/api/dispatch/needs").set(await auth("pco_operations", "o.chraibi"))).body).toMatchObject({ canCreate: true, canEdit: true, canEngage: true });
    await base().post("/api/dispatch/needs").set(await auth("admin")).send({ kind: "evac", urgency: "urgent", label: "x", incidentId: SEISME }).expect(403);
    await base().post("/api/dispatch/needs/REQ-5012/serve").set(await auth("admin")).send({ unitId: "U2", reason: "x" }).expect(403);
  });

  it("portée : l'administration voit tout, un poste déployé son opération, un poste non déployé rien", async () => {
    const admin = await board(await auth("admin"));
    expect(admin.needs.map((n) => n.id)).toEqual(["REQ-5004", "REQ-5012", "REQ-5015", "REQ-5009", "REQ-5011", "REQ-5013", "REQ-5014", "REQ-5007", "REQ-5010", "REQ-5008"]);
    expect(admin.needs.find((n) => n.id === "REQ-5008")).toMatchObject({ status: "cancelled", incidentId: CRUES });
    expect(admin.needs.find((n) => n.id === "REQ-5012")).toMatchObject({ incidentType: expect.any(String), target: [-8.36, 31.05] });
    expect(admin.needs.some((n) => "seeded" in n)).toBe(false);
    const deploye = await board(await bleue());
    expect(deploye.needs.length).toBeGreaterThan(0);
    expect(deploye.needs.every((n) => n.incidentId === SEISME)).toBe(true);
    expect((await board(await auth("pct_operations", "t-non-deploye"))).needs).toEqual([]);
    // Le PC FAR du séisme conduit aussi les crues (ADR 0042) : il en voit les besoins.
    expect(new Set((await board(far)).needs.map((n) => n.incidentId))).toEqual(new Set([SEISME, CRUES]));
    // Hors de portée, le besoin et l'incident sont « introuvables ».
    await base().post("/api/dispatch/needs/REQ-5007/serve").set(await auth("far_operations", "t-non-deploye")).send({ unitId: "U2", reason: "x", etaMin: 35 }).expect(404);
    await base().post("/api/dispatch/needs/REQ-5007/cancel").set(await bleue()).send({ reason: "x" }).expect(404);
    await base().post("/api/dispatch/needs").set(await bleue()).send({ kind: "evac", urgency: "urgent", label: "x", incidentId: CRUES }).expect(404);
  });

  it("inscrire : au point de l'incident par défaut ; une saisie illisible est refusée", async () => {
    const created = await inscrire("Citerne d'eau potable — Amizmiz");
    expect(created).toMatchObject({ status: "open", byName: expect.any(String), incidentId: SEISME });
    expect(created.target).toHaveLength(2);
    const who = await bleue();
    const post = (body: object) => base().post("/api/dispatch/needs").set(who).send({ kind: "evac", urgency: "urgent", label: "x", incidentId: SEISME, ...body });
    await post({ kind: "boat" }).expect(400);
    await post({ urgency: "low" }).expect(400);
    await post({ label: "   " }).expect(400);
    await post({ target: [-8.1] }).expect(400);
    await post({ target: [-300, 31] }).expect(400);
    await post({ extra: true }).expect(400);
    await post({ incidentId: "INC-0000" }).expect(404);
  });

  it("servir émet un ordre vers l'unité ; le besoin sort de la file ; l'unité n'est plus libre", async () => {
    const created = await inscrire("Groupe électrogène — hôpital de campagne");
    const res = await servir(created.id).expect(200);
    const served = (res.body.needs as Need[]).find((n) => n.id === created.id) as Need;
    expect(served).toMatchObject({ status: "served", served: { unitId: "U2" } });
    const mission = (await base().get(`/api/missions/${served.served?.missionId}`).set(await bleue()).expect(200)).body;
    expect(mission).toMatchObject({ kind: "order", incidentId: SEISME, state: "issued", to: { role: "resp_unit", entity: "U2" }, payload: { unitId: "U2", etaMin: 35 } });
    expect(mission.label).toContain(created.id);
    await servir(created.id, "U3").expect(409);
    const other = await inscrire("Second besoin pour la même unité");
    await servir(other.id, "U2").expect(409);
    await servir(other.id, "U999").expect(404);
    await servir(other.id, "U3", "  ").expect(400);
    await base().post(`/api/dispatch/needs/${created.id}/cancel`).set(await bleue()).send({ reason: "x" }).expect(409);

    // L'unité accepte puis termine : le besoin reste servi.
    const u2 = await unite();
    await base().post(`/api/missions/${mission.id}/accept`).set(u2).send({}).expect(201);
    await base().post(`/api/missions/${mission.id}/complete`).set(u2).send({}).expect(201);
    expect((await need(created.id)).status).toBe("served");
  });

  it("une unité empêchée puis relevée, ou un ordre annulé, remet le besoin dans la file", async () => {
    const created = await inscrire("Rotation EVASAN supplémentaire");
    const first = (await servir(created.id).expect(200)).body.needs.find((n: Need) => n.id === created.id) as Need;
    // Un ordre militaire ne se refuse pas : l'unité signale un empêchement, le PC FAR la relève.
    await base().post(`/api/missions/${first.served?.missionId}/decline`).set(await unite()).send({ reason: "Unité en maintenance" }).expect(403);
    await base().post(`/api/missions/${first.served?.missionId}/impediment`).set(await unite()).send({ reason: "Unité en maintenance" }).expect(201);
    expect((await need(created.id)).status).toBe("served");
    await base().post(`/api/missions/${first.served?.missionId}/impediment/decision`).set(far).send({ verdict: "released" }).expect(201);
    const back = await need(created.id);
    expect(back).toMatchObject({ status: "open", served: null });
    expect(back.history.at(-1)).toMatchObject({ kind: "reopened", cause: "cancelled", note: "Unité en maintenance" });

    const second = (await servir(created.id).expect(200)).body.needs.find((n: Need) => n.id === created.id) as Need;
    await base().post(`/api/missions/${second.served?.missionId}/cancel`).set(far).send({ reason: "Unité relevée" }).expect(201);
    const again = await need(created.id);
    expect(again).toMatchObject({ status: "open", served: null });
    expect(again.history.at(-1)).toMatchObject({ kind: "reopened", cause: "cancelled" });
  });

  it("affecter un moyen militaire revient au commandement et au PC FAR : le PC tactique demande, un besoin entre militaires n'existe pas pour les civils", async () => {
    const created = await inscrire("Renfort de déblaiement — Ouirgane");
    const serve = (who: Record<string, string>) => base().post(`/api/dispatch/needs/${created.id}/serve`).set(who).send({ unitId: "U5", reason: "x" });
    await serve(await bleue()).expect(403);
    await serve(await auth("pct_chef", "m.kettani")).expect(403);
    await serve(await auth("pco_operations", "o.chraibi")).expect(404);
    await serve(await auth("wali", "w.marrakech")).expect(403);
    const coia = await serve(await auth("coia", "a.berrami")).expect(200);
    expect((coia.body.needs as Need[]).find((n) => n.id === created.id)).toMatchObject({ status: "served", served: { unitId: "U5" } });
  });

  it("un civil inscrit une demande de concours et annule la sienne ; celle d'un militaire à un militaire, il ne la voit pas", async () => {
    const civil = await auth("pco_logistique", "k.filali");
    const res = await base().post("/api/dispatch/needs").set(civil).send({ kind: "logistics", urgency: "high", label: "Concours : couvertures pour Tahannaout", incidentId: SEISME }).expect(201);
    const sien = (res.body.needs as (Need & { label: string })[]).find((n) => n.label.startsWith("Concours :"))!;
    const militaire = await inscrire("Besoin du PC tactique");
    await base().post(`/api/dispatch/needs/${militaire.id}/cancel`).set(civil).send({ reason: "x" }).expect(404);
    const apres = await base().post(`/api/dispatch/needs/${sien.id}/cancel`).set(civil).send({ reason: "Reçu d'une association" }).expect(200);
    expect((apres.body.needs as Need[]).find((n) => n.id === sien.id)).toMatchObject({ status: "cancelled" });
  });

  it("annuler : motif requis ; un besoin annulé ne se sert ni ne s'annule plus", async () => {
    const created = await inscrire("Besoin inscrit en double");
    const who = await bleue();
    await base().post(`/api/dispatch/needs/${created.id}/cancel`).set(who).send({ reason: " " }).expect(400);
    const res = await base().post(`/api/dispatch/needs/${created.id}/cancel`).set(who).send({ reason: "Doublon" }).expect(200);
    expect((res.body.needs as (Need & { cancelNote: string })[]).find((n) => n.id === created.id)).toMatchObject({ status: "cancelled", cancelNote: "Doublon" });
    await base().post(`/api/dispatch/needs/${created.id}/cancel`).set(who).send({ reason: "Encore" }).expect(409);
    await servir(created.id, "U3").expect(409);
  });
});
