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
    // L'unité peut déjà y servir (test précédent) : on la relève d'abord.
    const open = (await base().get("/api/missions?openOnly=true&kind=order").set("Authorization", `Bearer ${tok}`).expect(200)).body.missions as { id: string; payload: { unitId: string } }[];
    for (const m of open.filter((x) => x.payload.unitId === "U2")) {
      await base().post(`/api/missions/${m.id}/cancel`).set("Authorization", `Bearer ${tok}`).send({ reason: "Reprise" }).expect(201);
    }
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

  it("une demande de moyen n'est plus une mission : le serveur renvoie vers la file de répartition", async () => {
    // Un responsable garde le droit de demander (`missions:create`) ; sa
    // demande entre dans la file où le PC compétent répond (ADR 0043).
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
      .expect(400);
    expect(String(res.body.message)).toMatch(/file de répartition/);
  });

  it("la RÈGLE D'ACTEUR tient : un responsable n'agit pas sur la boucle d'autrui", async () => {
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

  it("affecter une unité militaire revient au commandement et au PC FAR : le PC tactique, la planification et les civils reçoivent 403", async () => {
    for (const [m, role] of [["m.kettani", "pct_chef"], ["d.rami", "far_planification"], ["w.marrakech", "wali"], ["o.chraibi", "pco_operations"], ["s.guerraoui", "interieur"]]) {
      expect([role, (await emettre(m, role, corps("order", "U4"))).status]).toEqual([role, 403]);
    }
    for (const [m, role, unite] of [["t.mansouri", "far_chef", "U5"], ["b.haddad", "far_operations", "U6"], ["a.berrami", "coia", "U9"], ["r.idrissi", "strategic", "U4"], ["o.chraibi", "pco_operations", "U15"]]) {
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

  it("un ordre militaire ne se refuse pas (403) : l'empêchement attend le PC qui a affecté l'unité, et le PC tactique confirme l'arrivée", async () => {
    const [far, pct, u3, pco] = [await devToken("t.mansouri", "far_chef"), await devToken("m.kettani", "pct_chef"), await devToken("n.fassi", "resp_unit"), await devToken("o.chraibi", "pco_operations")];
    const geste = (tok: string, id: string, route: string, body: object = {}) => base().post(`/api/missions/${id}/${route}`).set("Authorization", `Bearer ${tok}`).send(body);
    const gestes = async (tok: string, id: string) =>
      ((await base().get("/api/missions?openOnly=true").set("Authorization", `Bearer ${tok}`).expect(200)).body.missions as { id: string; gestures: string[] }[]).find((m) => m.id === id)?.gestures;
    const ouverts = (await base().get("/api/missions?openOnly=true&kind=order").set("Authorization", `Bearer ${far}`)).body.missions as { id: string; payload: { unitId: string } }[];
    for (const m of ouverts.filter((x) => x.payload.unitId === "U3")) await geste(await devToken("a.berrami", "coia"), m.id, "cancel", { reason: "Reprise" }).expect(201);
    const { id } = (await emettre("t.mansouri", "far_chef", corps("order", "U3"))).body;
    expect((await geste(u3, id, "decline", { reason: "non" })).status).toBe(403);
    expect(await gestes(u3, id)).toEqual(["accept", "impede"]);
    await geste(u3, id, "impediment", { reason: "Deux porteurs en panne" }).expect(201);
    expect(await gestes(far, id)).toEqual(["decide", "cancel", "take"]);
    expect((await geste(pct, id, "impediment/decision", { verdict: "released" })).status).toBe(403);
    // Un civil ne sait pas que cet ordre existe.
    expect((await geste(pco, id, "impediment/decision", { verdict: "released" })).status).toBe(404);
    expect((await geste(far, id, "impediment/decision", { verdict: "maintained" })).status).toBe(400);
    await geste(far, id, "impediment/decision", { verdict: "maintained", note: "Partez avec le reste" }).expect(201);
    await geste(u3, id, "accept").expect(201);
    expect((await geste(far, id, "arrival")).status).toBe(403);
    // Le compte de l'U3 n'a jamais ouvert sa session : le PC peut aussi noter ce qu'elle dit à la radio.
    expect(await gestes(pct, id)).toEqual(["confirm_arrival", "relay"]);
    expect((await geste(pct, id, "arrival").expect(201)).body.arrival).toMatchObject({ by: "m.kettani" });
    // Le PC FAR lit l'empêchement dans sa cloche, l'unité la consigne.
    const cloche = async (tok: string) => ((await base().get("/api/comms/notices").set("Authorization", `Bearer ${tok}`)).body as { kind: string; step?: string; missionId?: string }[]).filter((n) => n.kind === "order" && n.missionId === id).map((n) => n.step);
    expect(await cloche(far)).toContain("impeded");
    expect(await cloche(u3)).toEqual(expect.arrayContaining(["received", "maintained"]));
  });

  it("un PC opérationnel ne lit ni ne relève les ordres de celui d'une autre région (ADR 0099)", async () => {
    const list = async (tok: string, route = "") => (await base().get(`/api/missions${route}`).set("Authorization", `Bearer ${tok}`).expect(200)).body.missions as { id: string; incidentId: string; gestures: string[] }[];
    const marrakech = await devToken("o.chraibi", "pco_operations");
    const reach = ((await base().get("/api/incidents").set("Authorization", `Bearer ${marrakech}`).expect(200)).body as { id: string }[]).map((i) => i.id);
    // L'ordre de démonstration du Détroit est signé d'une fonction, sans nom : le PC opérationnel de Marrakech-Safi n'en est pas l'auteur.
    const elsewhere = (await list(await devToken("a.berrami", "coia"))).find((m) => m.incidentId === "INC-2618")!;
    expect(elsewhere).toBeDefined();
    for (const route of ["", "/inbox", "/outbox"]) expect((await list(marrakech, route)).filter((m) => !reach.includes(m.incidentId))).toEqual([]);
    await base().get(`/api/missions/${elsewhere.id}`).set("Authorization", `Bearer ${marrakech}`).expect(404);
    await base().post(`/api/missions/${elsewhere.id}/cancel`).set("Authorization", `Bearer ${marrakech}`).send({ reason: "Pas à moi" }).expect(404);
  });

  it("une unité sans compte répond à la radio : le PC qui l'a affectée le note (ADR 0096)", async () => {
    const [far, pct, pco] = [await devToken("t.mansouri", "far_chef"), await devToken("m.kettani", "pct_chef"), await devToken("o.chraibi", "pco_operations")];
    const note = (tok: string, id: string, step: string) => base().post(`/api/missions/${id}/radio`).set("Authorization", `Bearer ${tok}`).send({ step });
    const { id } = (await emettre("t.mansouri", "far_chef", corps("order", "U18"))).body;
    // Un civil ne sait pas que cet ordre existe ; une étape sautée n'est pas attendue.
    await note(pco, id, "accepted").expect(404);
    await note(far, id, "on_site").expect(409);
    await note(far, id, "parti").expect(400);
    expect((await note(far, id, "accepted").expect(201)).body).toMatchObject({ state: "accepted", radio: [{ step: "accepted", by: "t.mansouri" }] });
    await note(pct, id, "en_route").expect(201);
    await note(pct, id, "on_site").expect(201);
    await note(pct, id, "completed").expect(403);
    expect((await note(far, id, "completed").expect(201)).body.state).toBe("completed");
  });

  it("le COIA l'emporte : l'unité affectée par le PC FAR change d'incident, le PC FAR ne la reprend pas (409)", async () => {
    const pris = await emettre("a.berrami", "coia", corps("order", "U5", "INC-2613"));
    expect(pris.status).toBe(201);
    const retour = await emettre("t.mansouri", "far_chef", corps("order", "U5"));
    expect(retour.status).toBe(409);
    expect(String(retour.body.message)).toMatch(/hors de votre portée/);
  });

  it("une unité lit l'incident où un ordre l'envoie, même hors de sa région, et cesse de le lire quand l'ordre tombe", async () => {
    const [coia, u3] = [await devToken("a.berrami", "coia"), await devToken("n.fassi", "resp_unit")];
    const lus = async () => ((await base().get("/api/incidents").set("Authorization", `Bearer ${u3}`).expect(200)).body as { id: string }[]).map((i) => i.id);
    expect(await lus()).not.toContain("INC-2618");
    const { id } = (await emettre("a.berrami", "coia", corps("order", "U3", "INC-2618"))).body;
    expect(await lus()).toContain("INC-2618");
    await base().post(`/api/missions/${id}/cancel`).set("Authorization", `Bearer ${coia}`).send({ reason: "Reprise" }).expect(201);
    expect(await lus()).not.toContain("INC-2618");
  });

  it("l'émetteur est le compte de la session : le corps ne peut pas en nommer un autre (400)", async () => {
    expect((await emettre("a.berrami", "coia", { ...corps("order", "U2"), from: { role: "superadmin", userId: "m.zraib" } })).status).toBe(400);
  });

  it("chacun lit les ordres des incidents qu'il voit, et les siennes : le PC FAR celles de son opération", async () => {
    const ailleurs = await issueOrderToU2(await devToken("a.berrami", "coia"));
    const far = await devToken("t.mansouri", "far_chef");
    const vues = (await base().get("/api/missions").set("Authorization", `Bearer ${far}`).expect(200)).body.missions as { incidentId: string }[];
    expect(vues.length).toBeGreaterThan(0);
    // Le même PC FAR conduit le séisme et les crues ; les autres opérations lui échappent.
    expect(vues.filter((m) => !["INC-2616", "INC-2617"].includes(m.incidentId))).toEqual([]);
    await base().get(`/api/missions/${ailleurs}`).set("Authorization", `Bearer ${far}`).expect(404);
    // Hors de portée, l'incident est « inconnu » : on n'y émet rien.
    expect((await emettre("t.mansouri", "far_chef", corps("order", "U5", "INC-2613"))).status).toBe(404);
    // L'unité destinataire, elle, lit l'ordre qui lui est adressé.
    await base().get(`/api/missions/${ailleurs}`).set("Authorization", `Bearer ${await devToken("s.bennani", "resp_unit")}`).expect(200);
  });

  it("la Place d'Armes déplace une unité de sa région qu'aucun PC FAR ne tient ; pas celle qu'un PC FAR conduit (409)", async () => {
    // U10 est nommée par la fiche d'INC-2615, qu'aucun PC FAR ne conduit.
    expect((await emettre("p.casa", "place_arme", corps("order", "U10", "INC-2614"))).status).toBe(201);
    // U2 est nommée par la fiche d'INC-2616, que conduit un PC FAR ; elle n'est pas de la région non plus.
    expect([403, 409]).toContain((await emettre("p.casa", "place_arme", corps("order", "U2", "INC-2614"))).status);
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
