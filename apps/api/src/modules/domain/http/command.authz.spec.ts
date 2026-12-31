// ============================================================================
// IRIS — qui déclare, active, installe et clôt (ADR 0042), via HTTP
//
// Les droits sont ceux que le commandement a cochés au questionnaire (q0 à q9) :
// la première partie les relit rôle par rôle, la seconde joue une opération
// d'un bout à l'autre.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";
import { ROLES, roleHasPermission, type Permission, type Role } from "@/shared/permissions";

/** Les rôles, hors Super Administrateur, qui détiennent ce droit. */
const holders = (p: Permission): Role[] => ROLES.filter((r) => r !== "superadmin" && roleHasPermission(r, p)).sort();
const roles = (...r: Role[]): Role[] => [...r].sort();

describe("Dispositif militaire et clôture — droits et gestes via HTTP", () => {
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
  const notices = (matricule: string) => app.get(NoticesService).listFor(matricule);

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

  it("les droits sont ceux que le commandement a donnés", () => {
    expect(holders("command:create")).toEqual(roles("admin", "coia", "interieur"));
    expect(holders("incidents:create")).toEqual(roles("admin", "coia", "strategic", "far_chef", "far_operations", "interieur"));
    expect(holders("signals:update")).toEqual(roles("coia", "strategic", "far_chef", "far_operations", "interieur", "pco_operations"));
    expect(holders("alert_level:update")).toEqual(roles("admin", "coia", "strategic", "interieur"));
    expect(holders("orsec:update")).toEqual(roles("admin", "coia", "strategic", "interieur", "wali"));
    expect(holders("closure:create")).toEqual(roles("far_chef", "far_operations", "pct_chef", "pct_operations", "interieur", "pco_operations"));
    expect(holders("closure:update")).toEqual(roles("admin", "coia", "strategic", "interieur"));
    expect(holders("plans:create")).toEqual(roles("far_planification", "far_operations", "pco_secretariat", "pco_technique"));
    expect(holders("plans:archive")).toEqual(roles("coia", "strategic", "place_arme", "far_chef", "pct_chef", "wali", "pco_secretariat"));
    for (const p of ["unit_assignments:create", "unit_assignments:update"] as const) {
      expect([p, holders(p)]).toEqual([p, roles("coia", "strategic", "place_arme", "far_chef", "far_operations", "pco_operations")]);
    }
    expect(holders("field_deployment:create")).toEqual(roles("admin", "coia", "far_chef", "far_logistique", "pco_logistique", "resp_hospital"));
    expect(holders("morgue_deployment:create")).toEqual(roles("admin", "far_chef", "far_logistique", "pco_logistique", "resp_hospital"));
    expect(holders("identities:view")).toEqual(
      roles("admin", "coia", "strategic", "place_arme", "far_chef", "far_operations", "pct_chef", "pct_operations", "interieur", "wali", "pco_secretariat", "pco_operations"),
    );
    expect(holders("audit:view")).toEqual(roles("admin"));
    // « Cellule opérations du PC opérationnel peut ajouter et déclarer des sous incidents. »
    expect(roleHasPermission("pco_operations", "subincidents:create")).toBe(true);
  });

  const feu = "INC-2618";
  const far = { chef: "t.mansouri", operations: "b.haddad" };
  const tactical = { chef: "s.bennani" };

  it("le Ministère de l'Intérieur demande le dispositif, il ne le compose pas", async () => {
    const mi = await auth("interieur", "s.guerraoui");
    const inc = (await base().get("/api/incidents").set(mi).expect(200)).body.find((i: { id: string }) => i.id === feu);
    expect(inc.command.requested.byName).toBe("Samir Guerraoui");
    // Déjà demandé dans la démonstration ; et composer revient au COIA.
    await base().post(`/api/incidents/${feu}/command/request`).set(mi).send({}).expect(409);
    await base().post(`/api/incidents/${feu}/command`).set(mi).send({ far }).expect(403);
    await base().post(`/api/incidents/${feu}/command/request`).set(await auth("wali", "w.marrakech")).send({}).expect(403);
    await base().post("/api/incidents/INC-2619/command/request").set(mi).send({ note: "Route nationale menacée" }).expect(200);
    expect(notices("a.berrami")[0]).toMatchObject({ kind: "command", step: "requested", incidentId: "INC-2619", note: "Route nationale menacée" });
  });

  it("le COIA active : la fiche le dit, les officiers voient l'opération et sont alertés", async () => {
    const coia = await auth("coia", "a.berrami");
    await base().post(`/api/incidents/${feu}/command`).set(coia).send({}).expect(400);
    await base().post(`/api/incidents/${feu}/command`).set(coia).send({ far: { chef: "b.haddad" } }).expect(400);
    await base().post(`/api/incidents/${feu}/command`).set(coia).send({ far: { chef: "x.inconnu" } }).expect(404);
    // Une composition refusée n'a déployé personne.
    expect((await base().get(`/api/incidents/${feu}/deployments`).set(coia)).body).toEqual([]);
    const res = await base().post(`/api/incidents/${feu}/command`).set(coia).send({ far, tactical, note: "Priorité aux douars" }).expect(200);
    expect(res.body.command).toMatchObject({
      requested: { by: "s.guerraoui" },
      far: { activated: { by: "a.berrami", note: "Priorité aux douars" }, seats: [{ matricule: "t.mansouri", role: "far_chef" }, { matricule: "b.haddad", role: "far_operations" }] },
      tactical: [{ id: "PCT-1", zone: "", seats: [{ matricule: "s.bennani", role: "pct_chef" }] }],
    });
    const posts = (await base().get(`/api/incidents/${feu}/deployments`).set(coia)).body.map((p: { matricule: string }) => p.matricule).sort();
    expect(posts).toEqual(["b.haddad", "s.bennani", "t.mansouri"]);
    for (const who of ["t.mansouri", "s.bennani", "s.guerraoui"]) expect(notices(who)[0]).toMatchObject({ step: "activated", incidentId: feu });
    await base().post(`/api/incidents/${feu}/command`).set(coia).send({ far }).expect(409);
    // Le chef a quitté le séisme : la composition d'Al Haouz l'a suivi.
    const seisme = (await base().get("/api/incidents").set(coia)).body.find((i: { id: string }) => i.id === "INC-2616");
    expect(seisme.command.far.seats.map((s: { matricule: string }) => s.matricule)).toEqual(["d.rami", "f.alaoui"]);
  });

  it("le chef du PC FAR installe un PC tactique par zone et déclare sans perdre son opération", async () => {
    const chef = await auth("far_chef", "t.mansouri");
    await base().post(`/api/incidents/${feu}/command/tactical`).set(chef).send({ chef: "m.kettani" }).expect(400);
    const two = await base().post(`/api/incidents/${feu}/command/tactical`).set(chef).send({ chef: "m.kettani", zone: "Versant nord" }).expect(200);
    expect(two.body.command.tactical.map((t: { zone: string }) => t.zone)).toEqual(["", "Versant nord"]);
    await base().post(`/api/incidents/${feu}/command/tactical`).set(await auth("pct_chef", "m.kettani")).send({ chef: "s.bennani", zone: "Sud" }).expect(403);
    const born = await base()
      .post("/api/incidents")
      .set(chef)
      .send({ type: "wildfire", titre: "Second foyer", region: "Tanger-Tétouan-Al Hoceïma", sev: "medium", st: "open", x: 1, y: 1, ll: [-5.3, 35.2] })
      .expect(201);
    expect(born.body.command.far).toMatchObject({ leadId: feu });
    const seen = (await base().get("/api/incidents").set(chef)).body.map((i: { id: string }) => i.id).sort();
    expect(seen).toEqual([feu, born.body.id].sort());
    // Le PC tactique, lui, ne voit que son terrain.
    expect((await base().get("/api/incidents").set(await auth("pct_chef", "m.kettani"))).body.map((i: { id: string }) => i.id)).toEqual([feu]);
  });

  it("relever un officier : son remplaçant prend la fonction du même geste, et chacun est prévenu", async () => {
    const coia = await auth("coia", "a.berrami");
    const seats = async (id: string) => {
      const inc = (await base().get("/api/incidents").set(coia)).body.find((i: { id: string }) => i.id === id);
      return [...inc.command.far.seats, ...(inc.command.tactical ?? []).flatMap((t: { seats: unknown[] }) => t.seats)].map((s: { matricule: string; role: string }) => `${s.role}:${s.matricule}`);
    };
    const relieve = (id: string, who: string, successor?: string) => base().delete(`/api/incidents/${id}/deployments/${who}${successor ? `?successor=${successor}` : ""}`).set(coia);
    // Refusé, rien n'a bougé : le remplaçant n'a pas la fonction, ou n'existe pas.
    await relieve(feu, "t.mansouri", "b.haddad").expect(400);
    await relieve(feu, "t.mansouri", "x.inconnu").expect(404);
    expect(await seats(feu)).toContain("far_chef:t.mansouri");

    const res = await relieve(feu, "t.mansouri", "r.benjelloun").expect(200);
    expect(res.body).toMatchObject({ matricule: "t.mansouri", successor: "r.benjelloun" });
    expect(await seats(feu)).toEqual(expect.arrayContaining(["far_chef:r.benjelloun", "far_operations:b.haddad"]));
    expect(await seats(feu)).not.toContain("far_chef:t.mansouri");
    // L'opération que ce PC FAR conduit en plus montre le même chef.
    const second = (await base().get("/api/incidents").set(coia)).body.find((i: { command?: { far?: { leadId?: string } } }) => i.command?.far?.leadId === feu);
    expect(await seats(second.id)).toContain("far_chef:r.benjelloun");
    expect((await base().get("/api/incidents").set(await auth("far_chef", "t.mansouri"))).body).toEqual([]);

    expect(notices("t.mansouri")[0]).toMatchObject({ step: "relieved", incidentId: feu });
    expect(notices("r.benjelloun")[0]).toMatchObject({ step: "designated", incidentId: feu, seat: { role: "far_chef" } });
    // Le chef change : tout son PC l'apprend, une fois.
    expect(notices("b.haddad")[0]).toMatchObject({ step: "joined", seat: { role: "far_chef" } });
  });

  it("retirer sans remplacer laisse la fonction à pourvoir, et le chef le sait", async () => {
    const coia = await auth("coia", "a.berrami");
    await base().delete(`/api/incidents/${feu}/deployments/b.haddad`).set(coia).expect(200);
    expect(notices("b.haddad")[0]).toMatchObject({ step: "relieved", incidentId: feu });
    expect(notices("r.benjelloun")[0]).toMatchObject({ step: "left", seat: { role: "far_operations" } });
    await base().post(`/api/incidents/${feu}/deployments`).set(coia).send({ matricule: "b.haddad", role: "far_operations" }).expect(201);
    expect(notices("b.haddad")[0]).toMatchObject({ step: "designated", seat: { role: "far_operations" } });
    expect(notices("r.benjelloun")[0]).toMatchObject({ step: "joined", seat: { role: "far_operations" } });
    await base().delete(`/api/incidents/${feu}/deployments/r.benjelloun?successor=t.mansouri`).set(coia).expect(200);
  });

  it("ouvrir une mission sans incident : le COIA seul", async () => {
    const mission = { nature: "mission", type: "flood", titre: "Aide humanitaire", region: "Drâa-Tafilalet", sev: "low", st: "open", x: 1, y: 1, ll: [-5.8, 30.3] };
    for (const [role, who] of [["interieur", "s.guerraoui"], ["strategic", "r.idrissi"]]) await base().post("/api/incidents").set(await auth(role, who)).send(mission).expect(403);
    const res = await base().post("/api/incidents").set(await auth("coia", "a.berrami")).send(mission).expect(201);
    expect(res.body).toMatchObject({ nature: "mission", st: "open" });
    await base().post("/api/incidents").set(await auth("wali", "w.marrakech")).send({ ...mission, nature: undefined }).expect(403);
  });

  it("clore se fait à deux, jamais en modifiant la fiche", async () => {
    const coia = await auth("coia", "a.berrami");
    const pct = await auth("pct_chef", "m.kettani");
    await base().patch(`/api/incidents/${feu}`).set(coia).send({ st: "closed" }).expect(409);
    await base().post(`/api/incidents/${feu}/closure`).set(coia).send({ note: "fini" }).expect(409);
    await base().post(`/api/incidents/${feu}/closure/proposal`).set(pct).send({}).expect(400);
    await base().post(`/api/incidents/${feu}/closure/proposal`).set(pct).send({ note: "Feu fixé, surveillance en place" }).expect(200);
    for (const who of ["a.berrami", "r.idrissi", "s.guerraoui", "t.mansouri"]) expect(notices(who)[0]).toMatchObject({ step: "closure_proposed", note: "Feu fixé, surveillance en place" });
    await base().post(`/api/incidents/${feu}/closure`).set(pct).send({}).expect(403);
    await base().post(`/api/incidents/${feu}/closure/refusal`).set(coia).send({}).expect(400);
    await base().post(`/api/incidents/${feu}/closure/refusal`).set(coia).send({ note: "Un douar à visiter" }).expect(200);
    expect(notices("m.kettani")[0]).toMatchObject({ step: "closure_refused", note: "Un douar à visiter" });
    await base().post(`/api/incidents/${feu}/closure/proposal`).set(pct).send({ note: "Douar visité" }).expect(200);
    const closed = await base().post(`/api/incidents/${feu}/closure`).set(await auth("interieur", "s.guerraoui")).send({}).expect(200);
    expect(closed.body).toMatchObject({ st: "closed", closure: { proposed: { by: "m.kettani" }, validated: { by: "s.guerraoui" } } });
    expect(closed.body.closedAt).toBeTruthy();
    await base().patch(`/api/incidents/${feu}`).set(coia).send({ st: "open" }).expect(409);
    await base().post(`/api/incidents/${feu}/reopening`).set(coia).send({ note: "Reprise au sud" }).expect(200);
    await base().post(`/api/incidents/${feu}/closure/proposal`).set(pct).send({ note: "Éteint" }).expect(200);
    await base().post(`/api/incidents/${feu}/closure`).set(coia).send({}).expect(200);
  });

  it("la fin du PC FAR se propose et se décide ; ses officiers quittent toutes ses opérations", async () => {
    const chef = await auth("far_chef", "t.mansouri");
    const coia = await auth("coia", "a.berrami");
    await base().post(`/api/incidents/${feu}/command/end`).set(chef).send({}).expect(403);
    await base().post(`/api/incidents/${feu}/command/end-proposal`).set(chef).send({}).expect(200);
    const end = await base().post(`/api/incidents/${feu}/command/end`).set(coia).send({}).expect(200);
    expect(end.body.command.far).toMatchObject({ endProposed: { by: "t.mansouri" }, ended: { by: "a.berrami" } });
    // La composition reste lisible ; les comptes, eux, sont libres.
    expect(end.body.command.far.seats).toHaveLength(2);
    expect((await base().get(`/api/incidents/${feu}/deployments`).set(coia)).body).toEqual([]);
    expect((await base().get("/api/incidents").set(chef)).body).toEqual([]);
    const led = (await base().get("/api/incidents").set(coia)).body.find((i: { titre: string }) => i.titre === "Second foyer");
    expect(led.command.far.ended).toBeTruthy();
    // Toujours à deux, même sans PC tactique : le Ministère de l'Intérieur propose, le COIA valide.
    await base().post(`/api/incidents/${led.id}/closure`).set(coia).send({ note: "Rattaché au premier foyer" }).expect(409);
    const mi = await auth("interieur", "s.guerraoui");
    await base().post(`/api/incidents/${led.id}/closure/proposal`).set(mi).send({ note: "Rattaché au premier foyer" }).expect(200);
    await base().post(`/api/incidents/${led.id}/closure`).set(mi).send({}).expect(409);
    await base().post(`/api/incidents/${led.id}/closure`).set(coia).send({}).expect(200);
  });

  it("le niveau d'alerte : motivé, daté, et chacun en est alerté", async () => {
    await base().patch("/api/alert-level").set(await auth("wali", "w.marrakech")).send({ level: 4, reason: "Répliques" }).expect(403);
    await base().patch("/api/alert-level").set(await auth("interieur", "s.guerraoui")).send({ level: 4 }).expect(400);
    const res = await base().patch("/api/alert-level").set(await auth("interieur", "s.guerraoui")).send({ level: 4, reason: "Répliques attendues" }).expect(200);
    expect(res.body).toMatchObject({ level: 4, change: { from: 3, byName: "Samir Guerraoui", note: "Répliques attendues" } });
    expect((await base().get("/api/alert-level").set(await auth("resp_shelter", "r.tahiri")).expect(200)).body).toEqual(res.body);
    expect(notices("n.zerouali")[0]).toMatchObject({ kind: "alert_level", level: 4, from: 3 });
    expect(notices("s.guerraoui")[0]?.kind).not.toBe("alert_level");
  });
});
