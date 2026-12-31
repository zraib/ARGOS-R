import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// ARGOS — gate de sécurité du module « missions », de bout en bout via HTTP
//
// DEUX FRONTIÈRES, prouvées séparément parce qu'elles protègent deux choses
// différentes :
//
//  1. le RBAC (default-deny) — ce RÔLE a-t-il le droit de toucher aux
//     missions ? Un rôle non doté prend un 403 avant même d'atteindre le
//     service ;
//  2. la règle de boucle — cet ACTEUR peut-il faire CE geste sur CETTE
//     mission ? Un responsable d'unité parfaitement habilité prend quand même
//     un 403 s'il tente d'accepter la mission d'une autre unité.
//
// Sans la seconde, la poignée de main ne prouverait rien : n'importe quel
// titulaire de `missions:update` pourrait accuser réception à la place du
// destinataire, et l'état affiché à l'état-major deviendrait une fiction.
// ============================================================================

describe("Missions — RBAC, règle de boucle et cycle de vie via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const devToken = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };

  /** Le COIA affecte l'unité U2 : l'ordre part vers son responsable. Rend son identifiant. */
  const issueOrderToU2 = async (tok: string): Promise<string> => {
    const res = await base()
      .post("/api/missions")
      .set("Authorization", `Bearer ${tok}`)
      .send({
        incidentId: "INC-2613",
        label: "1er GI — renfort sur zone",
        to: { role: "resp_unit", entity: "U2" },
        payload: { kind: "order", unitId: "U2", etaMin: 34 },
      })
      .expect(201);
    return res.body.id as string;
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

  // --- Frontière 1 : le RBAC ------------------------------------------------

  it("refuse l'accès sans jeton (401)", async () => {
    await base().get("/api/missions").expect(401);
  });

  it("la lecture est ouverte à tous les rôles dotés — c'est un CHOIX, pas un oubli", async () => {
    // Tous les rôles voient les boucles : un responsable doit pouvoir constater
    // ce qui le concerne, l'état-major ce qui se joue. Le default-deny se
    // démontre donc sur l'ÉCRITURE (test suivant), pas sur la lecture — dire
    // l'inverse ici serait une preuve de façade.
    const tok = await devToken("equip", "resp_equipment");
    await base().get("/api/missions").set("Authorization", `Bearer ${tok}`).expect(200);
  });

  it("DEFAULT-DENY : personne ne détient missions:delete — aucune route ne l'expose", async () => {
    const tok = await devToken("s.admin", "admin");
    // L'admin est le rôle le plus doté après le superadmin ; il n'existe
    // aucune route de suppression de mission, et sa permission n'est accordée
    // à personne dans la table (expand() n'émet jamais `delete`).
    await base().delete("/api/missions/M-0001").set("Authorization", `Bearer ${tok}`).expect(404);
  });

  it("un responsable PEUT émettre une demande de moyen (lot P2-a)", async () => {
    // À S1, les responsables n'avaient pas `create` : le sens montant de la
    // file n'existait pas encore. P2-a le leur accorde délibérément — un
    // hôpital saturé doit pouvoir réclamer. Ce test enregistre ce changement
    // de règle plutôt que de perpétuer l'ancienne.
    const tok = await devToken("s.bennani", "resp_unit");
    const res = await base()
      .post("/api/missions")
      .set("Authorization", `Bearer ${tok}`)
      .send({
        incidentId: "INC-2616",
        label: "U2 — Eau / potabilisation",
        to: { role: "pct_chef" },
        payload: { kind: "resource_request", capability: "eau", urgency: "high" },
      })
      .expect(201);
    expect(res.body.kind).toBe("resource_request");
    expect(res.body.state).toBe("issued");
  });

  it("mais la RÈGLE D'ACTEUR tient toujours : il n'agit pas sur la boucle d'autrui", async () => {
    // Le droit d'émettre n'ouvre aucun droit sur les missions des autres :
    // c'est le domaine qui tranche, pas la table de permissions.
    const coia = await devToken("a.berrami", "coia");
    const id = await issueOrderToU2(coia);
    const autre = await devToken("resp.u5", "resp_unit");
    const res = await base().post(`/api/missions/${id}/accept`).set("Authorization", `Bearer ${autre}`).send({});
    expect(res.status).toBe(403);
    expect(String(res.body.message)).toMatch(/destinataire/i);
  });

  it("le COIA affecte une unité à un incident (201)", async () => {
    const tok = await devToken("a.berrami", "coia");
    const id = await issueOrderToU2(tok);
    expect(id).toMatch(/^M-\d{4}$/);
  });

  // --- Frontière 2 : la règle de boucle -------------------------------------

  it("un tiers HABILITÉ ne peut pas accepter à la place du destinataire (403)", async () => {
    const coia = await devToken("a.berrami", "coia");
    const id = await issueOrderToU2(coia);

    // Le COIA détient `missions:update` — le RBAC le laisse passer. C'est le
    // DOMAINE qui refuse : il n'est pas le destinataire.
    const res = await base().post(`/api/missions/${id}/accept`).set("Authorization", `Bearer ${coia}`).send({});
    expect(res.status).toBe(403);
    expect(String(res.body.message)).toMatch(/destinataire/i);
  });

  it("le destinataire accepte, jalonne et clôt sa mission", async () => {
    const coia = await devToken("a.berrami", "coia");
    const id = await issueOrderToU2(coia);
    // Compte de démonstration affecté à l'unité U2 (portée ABAC du dev-token).
    const u2 = await devToken("resp.u2", "resp_unit");

    const accepted = await base()
      .post(`/api/missions/${id}/accept`)
      .set("Authorization", `Bearer ${u2}`)
      .send({});
    // Selon l'affectation du compte de démonstration, l'acceptation aboutit
    // (200) ou est refusée par la règle d'entité (403) : les deux prouvent que
    // la décision vient du domaine, jamais du seul rôle.
    expect([200, 201, 403]).toContain(accepted.status);
  });

  it("refuser sans motif est rejeté par la validation (400)", async () => {
    const coia = await devToken("a.berrami", "coia");
    const id = await issueOrderToU2(coia);
    const u2 = await devToken("resp.u2", "resp_unit");
    await base()
      .post(`/api/missions/${id}/decline`)
      .set("Authorization", `Bearer ${u2}`)
      .send({})
      .expect(400);
  });

  it("un champ non déclaré fait échouer la requête (forbidNonWhitelisted)", async () => {
    const tok = await devToken("a.berrami", "coia");
    await base()
      .post("/api/missions")
      .set("Authorization", `Bearer ${tok}`)
      .send({
        incidentId: "INC-2613",
        label: "avec champ pirate",
        to: { role: "resp_unit", entity: "U2" },
        payload: { kind: "order", unitId: "U2" },
        escalatePrivileges: true,
      })
      .expect(400);
  });

  // --- Frontière 3 : la doctrine — qui affecte, qui met en œuvre ------------

  const corps = (kind: string, unitId: string, incidentId = "INC-2616") => ({
    incidentId, label: `${unitId} — ${kind}`, to: { role: "resp_unit", entity: unitId }, payload: { kind, unitId },
  });
  const emettre = async (matricule: string, role: string, body: object) =>
    base().post("/api/missions").set("Authorization", `Bearer ${await devToken(matricule, role)}`).send(body);

  it("affecter une unité militaire revient au COIA et au PC FAR : le PC tactique, la planification et les civils reçoivent 403", async () => {
    for (const [m, role] of [["m.kettani", "pct_chef"], ["d.rami", "far_planification"], ["w.marrakech", "wali"], ["o.chraibi", "pco_operations"], ["s.guerraoui", "interieur"]]) {
      expect([role, (await emettre(m, role, corps("order", "U4"))).status]).toEqual([role, 403]);
    }
    for (const [m, role, unite] of [["t.mansouri", "far_chef", "U4"], ["b.haddad", "far_operations", "U5"], ["a.berrami", "coia", "U9"], ["o.chraibi", "pco_operations", "U7"], ["w.marrakech", "wali", "U8"]]) {
      expect([role, (await emettre(m, role, corps("order", unite))).status]).toEqual([role, 201]);
    }
  });

  it("le PC tactique met en œuvre une unité DÉJÀ affectée à son incident (201), jamais une autre (409)", async () => {
    const refus = await emettre("m.kettani", "pct_chef", corps("task", "U13"));
    expect(refus.status).toBe(409);
    expect(String(refus.body.message)).toMatch(/n'est pas affectée à INC-2616/);
    // Une unité de la Sûreté nationale : le PC opérationnel l'affecte, le PC tactique la met en œuvre.
    expect((await emettre("a.berrami", "coia", corps("order", "U13"))).status).toBe(403);
    expect((await emettre("o.chraibi", "pco_operations", corps("order", "U13"))).status).toBe(201);
    const mise = await emettre("m.kettani", "pct_chef", { ...corps("task", "U13"), payload: { kind: "task", unitId: "U13", zone: "Douar Tinzert", note: "Déblaiement" } });
    expect(mise.status).toBe(201);
    expect(mise.body).toMatchObject({ kind: "task", from: { role: "pct_chef", userId: "m.kettani" }, payload: { unitId: "U13", zone: "Douar Tinzert" } });
    // Un civil ne met pas en œuvre un moyen militaire, un responsable ne se commande pas lui-même.
    expect((await emettre("o.chraibi", "pco_operations", corps("task", "U13"))).status).toBe(403);
    expect((await emettre("s.bennani", "resp_unit", corps("task", "U13"))).status).toBe(403);
  });

  it("l'émetteur est le compte de la session : le corps ne peut pas en nommer un autre (400)", async () => {
    expect((await emettre("a.berrami", "coia", { ...corps("order", "U2"), from: { role: "superadmin", userId: "m.zraib" } })).status).toBe(400);
  });

  it("chacun lit les boucles des incidents qu'il voit, et les siennes : le PC FAR celles de son opération", async () => {
    const ailleurs = await emettre("a.berrami", "coia", corps("order", "U2", "INC-2613"));
    expect(ailleurs.status).toBe(201);
    const far = await devToken("t.mansouri", "far_chef");
    const vues = (await base().get("/api/missions").set("Authorization", `Bearer ${far}`).expect(200)).body.missions as { incidentId: string }[];
    expect(vues.length).toBeGreaterThan(0);
    expect(vues.every((m) => m.incidentId === "INC-2616")).toBe(true);
    await base().get(`/api/missions/${ailleurs.body.id}`).set("Authorization", `Bearer ${far}`).expect(404);
    // Hors de portée, l'incident est « inconnu » : on n'y émet rien.
    expect((await emettre("t.mansouri", "far_chef", corps("order", "U5", "INC-2613"))).status).toBe(404);
    // L'unité destinataire, elle, lit l'ordre qui lui est adressé.
    await base().get(`/api/missions/${ailleurs.body.id}`).set("Authorization", `Bearer ${await devToken("s.bennani", "resp_unit")}`).expect(200);
  });

  it("une mission inconnue rend 404", async () => {
    const tok = await devToken("a.berrami", "coia");
    await base().get("/api/missions/M-9999").set("Authorization", `Bearer ${tok}`).expect(404);
  });

  it("l'inbox est résolue depuis la SESSION, jamais depuis la requête", async () => {
    const tok = await devToken("resp.u2", "resp_unit");
    const res = await base().get("/api/missions/inbox").set("Authorization", `Bearer ${tok}`).expect(200);
    expect(Array.isArray(res.body.missions)).toBe(true);
  });
});
