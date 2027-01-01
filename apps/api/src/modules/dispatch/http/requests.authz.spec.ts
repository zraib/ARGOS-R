// ============================================================================
// IRIS — demandes d'une entité et comptes rendus via HTTP : un responsable agit
// au nom de la sienne, et d'elle seule
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { DomainService } from "@/modules/domain/domain.service";

interface Need {
  id: string;
  from: string;
  to: string;
  status: string;
  label: string;
  target: [number, number];
  entity?: { kind: string; id: string; name: string };
  served: { unitId: string; unitName: string; convoy?: { id: string; label: string } } | null;
  cancelNote: string;
  level: string;
  canAnswer: boolean;
  forwardTo: string | null;
}
interface Requests {
  entity: { kind: string; id: string; name: string };
  to: string;
  hospital?: { id: string; name: string };
  requests: Need[];
  received: Need[];
}

const SEISME = "INC-2616";

describe("Demandes d'une entité et comptes rendus — via HTTP", () => {
  let app: INestApplication;
  let domain: DomainService;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const auth = async (role: string, username: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const abri = () => auth("resp_shelter", "r.tahiri");
  const hmc = () => auth("resp_field_hospital", "n.zerouali");
  const pco = () => auth("pco_operations", "o.chraibi");
  const far = () => auth("far_operations", "b.haddad");
  const mine = async (who: Record<string, string>) => (await base().get("/api/dispatch/requests").set(who).expect(200)).body as Requests;
  const ask = async (who: Record<string, string>, label: string, code = 201, extra: object = {}) =>
    (await base().post("/api/dispatch/requests").set(who).send({ kind: "logistics", urgency: "high", label, incidentId: SEISME, ...extra }).expect(code)).body as Requests;
  const queue = async (who: Record<string, string>) => ((await base().get("/api/dispatch/needs").set(who).expect(200)).body as { needs: Need[] }).needs;
  const called = (r: Requests, label: string) => r.requests.find((n) => n.label === label) as Need;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    domain = app.get(DomainService);
  });

  afterAll(async () => {
    await app.close();
  });

  it("un responsable lit les demandes de son entité, et elles seules ; la conduite passe par la file", async () => {
    expect(await mine(await abri())).toMatchObject({ entity: { kind: "shelter", id: "AB-01", name: "Complexe sportif Amizmiz" }, to: "civil", requests: [{ id: "REQ-5014" }] });
    expect(await mine(await hmc())).toMatchObject({ entity: { kind: "field_hospital", id: "FH-1" }, to: "military", requests: [{ id: "REQ-5015" }] });
    await base().get("/api/dispatch/requests").set(await far()).expect(403);
    await base().get("/api/dispatch/requests").set(await auth("resp_shelter", "sans-abri")).expect(403);
    await base().get("/api/dispatch/requests").expect(401);
  });

  it("l'entité, le destinataire et le point viennent du compte, jamais de la requête", async () => {
    const civil = called(await ask(await abri(), "Deux groupes électrogènes"), "Deux groupes électrogènes");
    expect(civil).toMatchObject({ from: "civil", to: "civil", entity: { kind: "shelter", id: "AB-01" }, target: domain.entityOf("shelter", "AB-01")?.ll });
    expect(civil.target[1]).toBeCloseTo(31.2, 1);
    const militaire = called(await ask(await hmc(), "Oxygène médical"), "Oxygène médical");
    expect(militaire).toMatchObject({ from: "military", to: "military", entity: { id: "FH-1" } });
    await ask(await abri(), "x", 400, { to: "military" });
    await ask(await abri(), "x", 400, { target: [0, 0] });
    await ask(await abri(), "x", 404, { incidentId: "INC-2618" });
  });

  it("la demande entre dans la file de celui qui peut la servir ; un civil ne lit pas celle d'une entité militaire", async () => {
    const libelle = "Citerne d'eau potable";
    const id = called(await ask(await abri(), libelle), libelle).id;
    expect((await queue(await pco())).find((n) => n.id === id)).toMatchObject({ entity: { name: "Complexe sportif Amizmiz" } });
    expect((await queue(await pco())).some((n) => n.entity?.id === "FH-1")).toBe(false);
    expect((await queue(await far())).some((n) => n.entity?.id === "FH-1")).toBe(true);
    // Servie par une unité civile : le responsable de l'abri lit laquelle.
    await base().post(`/api/dispatch/needs/${id}/serve`).set(await pco()).send({ unitId: "U15", reason: "La plus proche", etaMin: 40 }).expect(200);
    expect(called(await mine(await abri()), libelle)).toMatchObject({ status: "served", served: { unitId: "U15" } });
    // Servie, elle ne se retire plus.
    await base().post(`/api/dispatch/requests/${id}/withdraw`).set(await abri()).send({ reason: "Plus besoin" }).expect(409);
  });

  it("un convoi chargé au parc répond à l'abri, qui le voit venir et le dit arrivé (ADR 0094)", async () => {
    const libelle = "Couvertures pour la nuit";
    const logistique = await auth("pco_logistique", "k.filali");
    const parc = async () => ((await base().get("/api/directory/means").set(logistique).expect(200)).body as { stock: { id: string; stock: number; engaged: number }[] }).stock.find((s) => s.id === "EQ-1175")!;
    const avant = await parc();
    const id = called(await ask(await abri(), libelle), libelle).id;
    const ici = { label: "Complexe sportif Amizmiz", ll: [-8.243, 31.216] };
    const convoi = { kind: "supply", label: "Couvertures pour Amizmiz", origin: { label: "Tahannaout", ll: [-7.95, 31.35] }, destination: ici, durationMin: 60, depart: true, stock: [{ id: "EQ-1175", qty: 200 }] };
    const envoyer = (corps: object, code: number) => base().post(`/api/dispatch/needs/${id}/convoy`).set(logistique).send(corps).expect(code);

    // Plus qu'il n'y en a, ou un article militaire : rien ne part, la demande attend toujours.
    await envoyer({ ...convoi, stock: [{ id: "EQ-1175", qty: 5000 }] }, 409);
    await envoyer({ ...convoi, stock: [{ id: "EQ-1140", qty: 10 }] }, 404);
    expect(called(await mine(await abri()), libelle).status).toBe("open");

    await envoyer(convoi, 200);
    expect(await parc()).toMatchObject({ stock: avant.stock - 200, engaged: avant.engaged + 200 });
    const suivie = called(await mine(await abri()), libelle);
    expect(suivie).toMatchObject({ status: "served", canReceive: true, served: { step: "moving", etaAt: expect.any(String), convoy: { label: "Couvertures pour Amizmiz" } } });
    await envoyer(convoi, 409);

    // Annulé en chemin : la demande attend de nouveau, le parc retrouve son compte.
    await base().post(`/api/transport/movements/${suivie.served!.convoy!.id}/cancel`).set(logistique).send({ reason: "Piste coupée" }).expect(200);
    expect(called(await mine(await abri()), libelle)).toMatchObject({ status: "open", served: null });
    expect(await parc()).toEqual(avant);

    await envoyer(convoi, 200);
    await base().post(`/api/dispatch/requests/${id}/received`).set(await hmc()).expect(404);
    const recue = called((await base().post(`/api/dispatch/requests/${id}/received`).set(await abri()).expect(200)).body as Requests, libelle);
    expect(recue).toMatchObject({ status: "served", canReceive: false, served: { step: "arrived" } });
    await base().post(`/api/dispatch/requests/${id}/received`).set(await abri()).expect(409);
  });

  it("le PC FAR envoie un convoi aux civils : ils le voient venir, sans savoir d'où", async () => {
    const libelle = "Deux cents tentes";
    const id = called(await ask(await abri(), libelle), libelle).id;
    await base().post(`/api/dispatch/needs/${id}/forward`).set(await pco()).send({}).expect(200);
    await base()
      .post(`/api/dispatch/needs/${id}/convoy`)
      .set(await far())
      .send({ kind: "supply", label: "Tentes, Escadron du Train — Marrakech", origin: { label: "Escadron du Train — Marrakech", ll: [-8.06, 31.67] }, destination: { label: "Amizmiz", ll: [-8.25, 31.22] }, durationMin: 90, depart: true, stock: [{ id: "EQ-1154", qty: 20 }] })
      .expect(200);
    const vu = ((await base().get("/api/transport/movements").set(await pco()).expect(200)).body as { movements: { needId?: string; label: string }[] }).movements.find((x) => x.needId === id);
    expect(vu).toMatchObject({ label: "Tentes, Moyen militaire", discreet: true, canConduct: false, canReceive: true, cargo: "Tente familiale 6 places × 20", origin: { label: "" } });
    expect(JSON.stringify(vu)).not.toMatch(/Escadron|U17|EQ-1154/);
    expect(called(await mine(await abri()), libelle)).toMatchObject({ served: { step: "moving" } });
  });

  it("un refus arrive avec son motif ; on retire les siennes, pas celles d'une autre entité", async () => {
    const refusee = called(await ask(await hmc(), "Hélicoptère de nuit"), "Hélicoptère de nuit").id;
    await base().post(`/api/dispatch/needs/${refusee}/cancel`).set(await far()).send({ reason: "Vol interdit cette nuit" }).expect(200);
    expect(called(await mine(await hmc()), "Hélicoptère de nuit")).toMatchObject({ status: "cancelled", cancelNote: "Vol interdit cette nuit" });

    const id = called(await ask(await hmc(), "Tentes chauffées"), "Tentes chauffées").id;
    await base().post(`/api/dispatch/requests/${id}/withdraw`).set(await abri()).send({ reason: "x" }).expect(404);
    const apres = (await base().post(`/api/dispatch/requests/${id}/withdraw`).set(await hmc()).send({ reason: "Reçues d'un autre site" }).expect(200)).body as Requests;
    expect(called(apres, "Tentes chauffées").status).toBe("cancelled");
  });

  it("hôpital de campagne : son hôpital de rattachement reçoit, puis PC tactique, PC FAR et COIA, un clic à chaque fois", async () => {
    const libelle = "Trois anesthésistes";
    const demande = called(await ask(await hmc(), libelle, 201, { kind: "medical", urgency: "urgent" }), libelle);
    expect(demande).toMatchObject({ level: "hospital", canAnswer: false });
    expect(await mine(await hmc())).toMatchObject({ hospital: { id: "H4", name: "Hôpital Militaire Avicenne" }, received: [] });

    const h4 = await auth("resp_hospital", "s.moutaouakil");
    const tenir = async (who: Record<string, string>, geste: string, corps: object, code = 200) =>
      (await base().post(`/api/dispatch/requests/${demande.id}/${geste}`).set(who).send(corps).expect(code)).body as Requests;
    // Le directeur d'un autre hôpital ne la voit pas ; le responsable du site ne répond pas à la sienne.
    expect((await mine(h4)).received).toEqual([]);
    await tenir(h4, "forward", {}, 404);
    await tenir(await hmc(), "settle", { note: "x" }, 404);

    const geste = async (role: string, matricule: string, quoi: string, corps: object, code: number) =>
      base().post(`/api/dispatch/needs/${demande.id}/${quoi}`).set(await auth(role, matricule)).send(corps).expect(code);
    // Le PC tactique répond à la place de l'hôpital, et transmet au PC FAR, qui transmet au COIA.
    await geste("pct_logistique", "y.sabri", "forward", {}, 200);
    expect((await queue(await far())).find((n) => n.id === demande.id)).toMatchObject({ level: "far", canAnswer: true, forwardTo: "coia" });
    await geste("pct_logistique", "y.sabri", "settle", { note: "x" }, 403);
    await geste("far_logistique", "f.alaoui", "forward", { note: "Plus personne au PC FAR" }, 200);
    await geste("far_logistique", "f.alaoui", "settle", { note: "x" }, 403);
    await geste("coia", "a.berrami", "settle", { note: " " }, 400);
    await geste("coia", "a.berrami", "forward", {}, 409);
    await geste("coia", "a.berrami", "settle", { note: "Équipe de Rabat en vol, arrivée 18 h" }, 200);
    expect(called(await mine(await hmc()), libelle)).toMatchObject({ status: "settled", settleNote: "Équipe de Rabat en vol, arrivée 18 h" });
  });

  it("compte rendu : un responsable rend compte de son entité, hôpital de campagne compris", async () => {
    const rendre = async (who: Record<string, string>, entityKind: string, entityId: string, code: number) =>
      (await base().post("/api/sitreps").set(who).send({ entityKind, entityId, state: "strained", needs: "Eau" }).expect(code)).body;
    expect(await rendre(await hmc(), "field_hospital", "FH-1", 201)).toMatchObject({ entityKind: "field_hospital", snapshot: { lits: 60, occ: 48 } });
    await rendre(await hmc(), "field_hospital", "FH-2", 403);
    await rendre(await hmc(), "hospital", "H4", 403);
    await rendre(await far(), "unit", "U99", 404);
    await rendre(await pco(), "field_hospital", "FH-1", 404);
    // Il relit les siens ; l'abri n'en voit rien.
    const lus = async (who: Record<string, string>) => ((await base().get("/api/sitreps").set(who).expect(200)).body.sitreps as { entityId: string }[]).map((s) => s.entityId);
    expect(new Set(await lus(await hmc()))).toEqual(new Set(["FH-1"]));
    expect(await lus(await abri())).not.toContain("FH-1");
  });

  it("retards : seules figurent les entités dont un compte répond ; un responsable n'y lit que la sienne", async () => {
    const retards = async (who: Record<string, string>) => ((await base().get("/api/sitreps/missing").set(who).expect(200)).body.missing as { entityId: string }[]).map((m) => m.entityId);
    const tous = await retards(await auth("coia", "a.berrami"));
    expect(tous).toEqual(expect.arrayContaining(["M3", "H2"]));
    expect(tous).not.toContain("H7");
    expect(await retards(await auth("resp_hospital", "s.moutaouakil"))).toEqual(["H2"]);
  });

  it("relance : celui qui conduit alerte le responsable, une fois ; elle s'efface au compte rendu (ADR 0075)", async () => {
    type Late = { entityId: string; holders: string[]; reminder?: { byName: string; againAt: string } };
    const morgue = await auth("resp_morgue", "j.bouzid");
    const retard = async () => ((await base().get("/api/sitreps/missing").set(await far()).expect(200)).body.missing as Late[]).find((m) => m.entityId === "M3");
    const relancer = async (who: Record<string, string>, entityId: string, code: number, entityKind = "morgue") =>
      (await base().post("/api/sitreps/remind").set(who).send({ entityKind, entityId }).expect(code)).body;

    expect((await retard())?.reminder).toBeUndefined();
    await relancer(morgue, "M3", 403);
    await relancer(await far(), "M99", 404);
    // Un moyen militaire que le PC opérationnel ne voit pas n'existe pas pour lui.
    await relancer(await pco(), "FH-1", 404, "field_hospital");
    // À jour : rien à relancer.
    await relancer(await far(), "AB-01", 409, "shelter");

    expect(await relancer(await far(), "M3", 200)).toMatchObject({ holders: ["Médecin-Cne Jamal Bouzid"], reminder: { byName: DEMO_PEOPLE.farOperations } });
    const relance = (await retard())!.reminder!;
    expect(relance.byName).toBe(DEMO_PEOPLE.farOperations);
    expect(Date.parse(relance.againAt)).toBeGreaterThan(Date.now());
    const avis = (await base().get("/api/comms/notices").set(morgue).expect(200)).body as { kind: string; about?: string[] }[];
    expect(avis[0]).toMatchObject({ kind: "sitrep_due", about: ["M3"] });
    // Un autre poste ne relance pas dans la foulée.
    expect((await relancer(await auth("coia", "a.berrami"), "M3", 409)).message).toContain("Bilal Haddad");

    await base().post("/api/sitreps").set(morgue).send({ entityKind: "morgue", entityId: "M3", state: "nominal" }).expect(201);
    expect(await retard()).toBeUndefined();
  });
});
