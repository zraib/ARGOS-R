import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// ARGOS — gouvernance : qui supprime quoi (lots G1 et G2)
//
// La règle du dépôt est monolithique : PERSONNE ne supprime, sauf le Super
// Administrateur. `expand()` n'émet jamais `delete` ; seul le joker `*` du
// superadmin porte ces permissions.
//
// Ce fichier le PROUVE au lieu de l'affirmer. L'administrateur — le rôle le
// plus doté après le superadmin — se voit refuser la suppression d'un incident
// ET celle d'un canal. Une règle sans exception se vérifie par un test ; une
// règle avec exceptions se vérifie par une matrice, et se casse en silence.
// ============================================================================

describe("Gouvernance — suppressions réservées au Super Administrateur", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const devToken = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };

  const createIncident = async (tok: string, titre: string, region = "Fès-Meknès"): Promise<string> => {
    const res = await base()
      .post("/api/incidents")
      .set("Authorization", `Bearer ${tok}`)
      .send({
        type: "wildfire", titre, region,
        sev: "high", st: "open", x: 300, y: 150, ll: [-5.11, 33.53],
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

  // --- G2 · incidents ------------------------------------------------------

  it("l'ADMINISTRATEUR ne peut PAS supprimer un incident (403)", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — admin");
    await base().delete(`/api/incidents/${id}`).set("Authorization", `Bearer ${admin}`).expect(403);
    // Et il est toujours là.
    const list = await base().get("/api/incidents").set("Authorization", `Bearer ${admin}`).expect(200);
    expect((list.body as { id: string }[]).some((i) => i.id === id)).toBe(true);
  });

  it("la CONDUITE (pco_operations) ne peut pas non plus (403)", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — pco_operations");
    const pco_operations = await devToken("o.chraibi", "pco_operations");
    await base().delete(`/api/incidents/${id}`).set("Authorization", `Bearer ${pco_operations}`).expect(403);
  });

  it("le SUPERADMIN supprime, et la cascade emporte les boucles", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — cascade");
    const coia = await devToken("a.berrami", "coia");

    // Une boucle ouverte sur cet incident.
    await base()
      .post("/api/missions")
      .set("Authorization", `Bearer ${coia}`)
      .send({
        incidentId: id, label: "Renfort",
        to: { role: "resp_unit", entity: "U9" },
        payload: { kind: "order", unitId: "U9" },
      })
      .expect(201);
    const before = await base().get(`/api/missions?incidentId=${id}`).set("Authorization", `Bearer ${coia}`).expect(200);
    expect(before.body.missions).toHaveLength(1);

    const su = await devToken("m.zraib", "superadmin");
    await base().delete(`/api/incidents/${id}`).set("Authorization", `Bearer ${su}`).expect(200);

    // L'incident ET ses boucles ont disparu.
    const list = await base().get("/api/incidents").set("Authorization", `Bearer ${su}`).expect(200);
    expect((list.body as { id: string }[]).some((i) => i.id === id)).toBe(false);
    const after = await base().get(`/api/missions?incidentId=${id}`).set("Authorization", `Bearer ${su}`).expect(200);
    expect(after.body.missions).toHaveLength(0);
  });

  it("le chef du PC tactique modifie SA fiche mais n'archive pas (403) ; le PC opérationnel non plus, l'état-major général oui", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — archivage", "Marrakech-Safi");
    // Avant son déploiement, l'opération n'existe pas pour lui.
    const pct_chef = await devToken("m.kettani", "pct_chef");
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${pct_chef}`).send({ st: "prog" }).expect(404);
    await base().post(`/api/incidents/${id}/deployments`).set("Authorization", `Bearer ${admin}`).send({ matricule: "m.kettani" }).expect(201);
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${pct_chef}`).send({ st: "prog" }).expect(200);
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${pct_chef}`).send({ archived: true }).expect(403);
    const pco_operations = await devToken("o.chraibi", "pco_operations");
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${pco_operations}`).send({ archived: true }).expect(403);
    // Un incident s'archive une fois clos.
    const etatMajor = await devToken("r.idrissi", "strategic");
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${etatMajor}`).send({ archived: true }).expect(409);
    await base().post(`/api/incidents/${id}/closure/proposal`).set("Authorization", `Bearer ${pct_chef}`).send({ note: "Exercice terminé" }).expect(200);
    await base().post(`/api/incidents/${id}/closure`).set("Authorization", `Bearer ${etatMajor}`).send({}).expect(200);
    const res = await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${etatMajor}`).send({ archived: true }).expect(200);
    expect((res.body as { archived?: boolean }).archived).toBe(true);
  });

  it("déclarer garde l'incident sous les yeux : le chef du PC FAR en prend la conduite ; le PC opérationnel et le PC tactique signalent (403)", async () => {
    const corps = { type: "flood", titre: "Crue test — déclaration", region: "Marrakech-Safi", x: 0, y: 0, ll: [-7.5, 33.5], sev: "low", st: "open" };
    for (const [m, role] of [["o.chraibi", "pco_operations"], ["w.marrakech", "wali"], ["m.kettani", "pct_chef"]]) {
      await base().post("/api/incidents").set("Authorization", `Bearer ${await devToken(m, role)}`).send(corps).expect(403);
    }
    const su = await devToken("m.zraib", "superadmin");
    const m = `far.declare.${Date.now()}`;
    await base().post("/api/iam/users").set("Authorization", `Bearer ${su}`).send({ matricule: m, nom: "Chef", roles: ["far_chef"] }).expect(201);
    const far = await devToken(m, "far_chef");
    const siens = async () => ((await base().get("/api/incidents").set("Authorization", `Bearer ${far}`).expect(200)).body as { id: string }[]).map((i) => i.id).sort();
    const a = (await base().post("/api/incidents").set("Authorization", `Bearer ${far}`).send(corps).expect(201)).body as { id: string };
    expect(await siens()).toEqual([a.id]);
    // Il en déclare un second sans perdre le premier de vue : son PC FAR conduit les deux.
    const b = (await base().post("/api/incidents").set("Authorization", `Bearer ${far}`).send(corps).expect(201)).body as { id: string };
    expect(await siens()).toEqual([a.id, b.id].sort());
  });

  it("le Ministère de l'Intérieur déclare partout et tient sa fiche ; le COIA est prévenu aussitôt", async () => {
    const mi = await devToken("s.guerraoui", "interieur");
    const corps = { type: "flood", titre: "Crue test — Ministère", region: "L'Oriental", x: 0, y: 0, ll: [-1.9, 34.68], sev: "high", st: "open" };
    const id = ((await base().post("/api/incidents").set("Authorization", `Bearer ${mi}`).send(corps).expect(201)).body as { id: string }).id;
    const coia = await devToken("a.berrami", "coia");
    const avis = (await base().get("/api/comms/notices").set("Authorization", `Bearer ${coia}`).expect(200)).body;
    expect(JSON.stringify(avis)).toContain(id);
    // Il tient la fiche ; il ne désigne aucun officier militaire.
    await base().patch(`/api/incidents/${id}`).set("Authorization", `Bearer ${mi}`).send({ st: "prog" }).expect(200);
    await base().post(`/api/incidents/${id}/deployments`).set("Authorization", `Bearer ${mi}`).send({ matricule: "y.tazi" }).expect(403);
  });

  it("nommer des unités sur la fiche, c'est les affecter : le COIA oui, le chef de PC tactique et les civils non (403)", async () => {
    const corps = { type: "flood", titre: "Crue test — unités", region: "Marrakech-Safi", x: 0, y: 0, ll: [-7.5, 33.5], sev: "low", st: "open" };
    const responders = { units: ["U2"], hospitals: [], morgues: [] as string[] };
    const pco = await devToken("o.chraibi", "pco_operations");
    await base().post("/api/incidents").set("Authorization", `Bearer ${pco}`).send({ ...corps, responders }).expect(403);
    const coia = await devToken("a.berrami", "coia");
    const inc = (await base().post("/api/incidents").set("Authorization", `Bearer ${coia}`).send({ ...corps, responders }).expect(201)).body as { id: string };
    const pct = await devToken("m.kettani", "pct_chef");
    await base().patch("/api/incidents/INC-2616").set("Authorization", `Bearer ${pct}`).send({ responders: { ...responders, units: ["U14"] } }).expect(404);
    await base().post(`/api/incidents/${inc.id}/deployments`).set("Authorization", `Bearer ${coia}`).send({ matricule: "m.kettani" }).expect(201);
    await base().patch(`/api/incidents/${inc.id}`).set("Authorization", `Bearer ${pct}`).send({ responders: { ...responders, units: ["U2", "U14"] } }).expect(403);
    // Garder les unités déjà affectées en corrigeant le reste de la fiche passe.
    await base().patch(`/api/incidents/${inc.id}`).set("Authorization", `Bearer ${pct}`).send({ sev: "high", responders }).expect(200);
  });

  it("le COIA compose le PC FAR et installe le PC tactique ; le chef du PC FAR ne désigne pas le sien, celui du PC tactique complète ses équipes", async () => {
    const coia = await devToken("a.berrami", "coia");
    const corps = { type: "earthquake", titre: "Séisme test — activation", region: "Marrakech-Safi", x: 0, y: 0, ll: [-7.5, 33.5], sev: "high", st: "open" };
    const id = ((await base().post("/api/incidents").set("Authorization", `Bearer ${coia}`).send(corps).expect(201)).body as { id: string }).id;
    const envoyer = async (qui: [string, string], matricule: string) =>
      (await base().post(`/api/incidents/${id}/deployments`).set("Authorization", `Bearer ${await devToken(...qui)}`).send({ matricule })).status;
    for (const m of ["t.mansouri", "b.haddad", "m.kettani"]) expect([m, await envoyer(["a.berrami", "coia"], m)]).toEqual([m, 201]);
    expect(await envoyer(["t.mansouri", "far_chef"], "f.alaoui")).toBe(403);
    expect(await envoyer(["m.kettani", "pct_chef"], "f.alaoui")).toBe(403);
    expect(await envoyer(["m.kettani", "pct_chef"], "y.sabri")).toBe(201);
    expect(await envoyer(["t.mansouri", "far_chef"], "z.lahlou")).toBe(201);
    const choix = async (qui: [string, string]) =>
      ((await base().get("/api/deployable-posts").set("Authorization", `Bearer ${await devToken(...qui)}`).expect(200)).body as { roles: string[] }[]).flatMap((p) => p.roles);
    expect((await choix(["m.kettani", "pct_chef"])).some((r) => r.startsWith("far_"))).toBe(false);
    expect(await choix(["a.berrami", "coia"])).toEqual(expect.arrayContaining(["far_chef", "far_logistique", "pct_chef", "pct_securite"]));
  });

  it("supprimer un incident inconnu rend 404, pas un succès silencieux", async () => {
    const su = await devToken("m.zraib", "superadmin");
    await base().delete("/api/incidents/INC-0000").set("Authorization", `Bearer ${su}`).expect(404);
  });

  // --- G1 · canaux ---------------------------------------------------------

  it("l'incident naît avec son canal, et l'ADMIN ne peut pas le supprimer (403)", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — canal");
    const chanId = `c-${id.toLowerCase()}`;

    const comms = await base().get("/api/comms").set("Authorization", `Bearer ${admin}`).expect(200);
    const names = (comms.body.categories as { chans: { id: string }[] }[]).flatMap((c) => c.chans.map((x) => x.id));
    expect(names).toContain(chanId);

    await base().delete(`/api/comms/channels/${chanId}`).set("Authorization", `Bearer ${admin}`).expect(403);
  });

  it("le SUPERADMIN se voit refuser la suppression tant que l'incident est ACTIF (400)", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — canal actif");
    const su = await devToken("m.zraib", "superadmin");
    const res = await base().delete(`/api/comms/channels/c-${id.toLowerCase()}`).set("Authorization", `Bearer ${su}`);
    expect(res.status).toBe(400);
    expect(String(res.body.message)).toMatch(/actif|archivez/i);
  });

  it("l'admin peut RENOMMER un canal et gérer ses membres — il ne peut simplement pas supprimer", async () => {
    const admin = await devToken("h.alami", "admin");
    const id = await createIncident(admin, "Incident de test — membres");
    const chanId = `c-${id.toLowerCase()}`;

    const renamed = await base()
      .patch(`/api/comms/channels/${chanId}`)
      .set("Authorization", `Bearer ${admin}`)
      .send({ topic: "Coordination secteur nord" })
      .expect(200);
    expect(renamed.body.topic).toBe("Coordination secteur nord");

    const withMembers = await base()
      .post(`/api/comms/channels/${chanId}/members`)
      .set("Authorization", `Bearer ${admin}`)
      .send({ matricules: ["i.benfares", "n.fassi"] })
      .expect(201);
    expect(withMembers.body.members).toEqual(expect.arrayContaining(["i.benfares", "n.fassi"]));

    const removed = await base()
      .delete(`/api/comms/channels/${chanId}/members/n.fassi`)
      .set("Authorization", `Bearer ${admin}`)
      .expect(200);
    expect(removed.body.members).not.toContain("n.fassi");
  });
});
