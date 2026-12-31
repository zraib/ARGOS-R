// ============================================================================
// IRIS — mouvements de transport via HTTP : qui lit, qui agit, sur quels
// incidents, et d'où vient la position d'un convoi en route
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { NoticesService } from "@/modules/realtime/notices.service";

interface Movement {
  id: string;
  incidentId: string;
  label: string;
  status: string;
  vehicles: { id: string; plate: string; found: boolean }[];
  position: { ll: number[]; source: string } | null;
  lastReport: { ll: number[] | null; byName: string } | null;
  history: { kind: string; byName: string }[];
  etaMin: number;
  progress: number;
}
interface Board {
  movements: Movement[];
  canCreate: boolean;
  canEdit: boolean;
  fleet: { id: string; plate: string }[];
}

describe("Mouvements de transport — droits, portée et gestes via HTTP", () => {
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
  // Données du seed : l'équipe opérations `y.tazi` est déployée sur le séisme
  // d'Al Haouz, où roulent les cinq mouvements de démonstration.
  const SEISME = "INC-2616";
  const CRUES = "INC-2617";
  const bleue = () => auth("pct_operations", "y.tazi");
  const board = async (who: Record<string, string>) => (await base().get("/api/transport/movements").set(who).expect(200)).body as Board;
  const RABAT = { label: "Rabat", ll: [-6.84, 34.02] };
  const MARRAKECH = { label: "Marrakech", ll: [-8.01, 31.63] };
  const nouveau = (over: object = {}) => ({ incidentId: SEISME, label: "Convoi test", origin: RABAT, destination: MARRAKECH, durationMin: 300, ...over });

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

  it("sans session : 401 ; les anciens mouvements du domaine ne sont plus servis", async () => {
    await base().get("/api/transport/movements").expect(401);
    await base().post("/api/transport/movements").send({}).expect(401);
    await base().get("/api/dispatch/movements").set(await auth("admin")).expect(404);
  });

  it("lecture : ceux qui conduisent et ceux qui soutiennent ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "coia", "strategic", "place_arme", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pct_chef", "pct_securite", "pct_operations", "pct_logistique", "far_chef", "far_operations", "far_logistique"]) {
      const res = await base().get("/api/transport/movements").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.movements)).toBe(true);
    }
    for (const role of ["interieur", "pco_technique", "pco_communication", "far_planification", "resp_unit", "resp_hospital"]) {
      await base().get("/api/transport/movements").set(await auth(role)).expect(403);
    }
  });

  it("les droits du compte sont dits avec les mouvements ; le parc n'est servi qu'à qui agit", async () => {
    expect(await board(await auth("admin"))).toMatchObject({ canCreate: false, canEdit: false, fleet: [] });
    const deploye = await board(await bleue());
    expect(deploye).toMatchObject({ canCreate: true, canEdit: true });
    expect(deploye.fleet.length).toBeGreaterThan(0);
    await base().post("/api/transport/movements").set(await auth("admin")).send(nouveau()).expect(403);
    await base().post("/api/transport/movements/TR-5/depart").set(await auth("admin")).expect(403);
  });

  it("portée : l'administration voit tout, un poste déployé son opération, un poste non déployé rien", async () => {
    const su = await auth("superadmin", "m.zraib");
    const crue = (await base().post("/api/transport/movements").set(su).send(nouveau({ incidentId: CRUES, label: "Barque — Ourika" })).expect(201)).body as Board;
    const id = crue.movements.find((m) => m.label === "Barque — Ourika")!.id;
    const admin = await board(await auth("admin"));
    expect(admin.movements.map((m) => m.id)).toEqual(expect.arrayContaining(["TR-1", "TR-2", "TR-3", "TR-4", "TR-5", id]));
    expect(admin.movements.some((m) => "seeded" in m)).toBe(false);
    const deploye = await board(await bleue());
    expect(deploye.movements.length).toBeGreaterThan(0);
    expect(deploye.movements.every((m) => m.incidentId === SEISME)).toBe(true);
    expect((await board(await auth("pct_operations", "t-non-deploye"))).movements).toEqual([]);
    // Hors de portée, le mouvement et l'incident sont « introuvables ».
    await base().post(`/api/transport/movements/${id}/depart`).set(await bleue()).expect(404);
    await base().patch(`/api/transport/movements/${id}`).set(await bleue()).send({ note: "x" }).expect(404);
    await base().post("/api/transport/movements").set(await bleue()).send(nouveau({ incidentId: CRUES })).expect(404);
  });

  it("inscrire : une saisie illisible est refusée, un véhicule inconnu aussi", async () => {
    const who = await bleue();
    const post = (over: object) => base().post("/api/transport/movements").set(who).send(nouveau(over));
    await post({ kind: "teleport" }).expect(400);
    await post({ label: "   " }).expect(400);
    await post({ durationMin: 0 }).expect(400);
    await post({ origin: { label: "Nulle part", ll: [-300, 31] } }).expect(400);
    await post({ extra: true }).expect(400);
    await post({ vehicleIds: ["VH-99"] }).expect(404);
    await post({ incidentId: "INC-0000" }).expect(404);
  });

  it("cycle : inscrit, parti, point de situation, arrivé ; signé du compte, refus d'état en 409", async () => {
    const who = await bleue();
    const created = (await base().post("/api/transport/movements").set(who).send(nouveau({ label: "Convoi cycle", vehicleIds: ["VH-2"] })).expect(201)).body as Board;
    const m = created.movements.find((x) => x.label === "Convoi cycle")!;
    expect(m).toMatchObject({ status: "planned", vehicles: [{ id: "VH-2", found: true }] });
    expect(m.vehicles[0].plate).toMatch(/^21-/);
    const url = `/api/transport/movements/${m.id}`;
    await base().patch(url).set(who).send({}).expect(400);
    await base().post(`${url}/report`).set(who).send({ etaMin: 30 }).expect(409);
    await base().post(`${url}/depart`).set(who).expect(200);
    await base().post(`${url}/depart`).set(who).expect(409);
    await base().post(`${url}/report`).set(who).send({}).expect(400);
    const reported = ((await base().post(`${url}/report`).set(who).send({ ll: [-7.4, 32.8], etaMin: 200, note: "Col franchi" }).expect(200)).body as Board).movements.find((x) => x.id === m.id)!;
    expect(reported.lastReport).toMatchObject({ ll: [-7.4, 32.8] });
    expect(reported.lastReport!.byName).not.toBe("");
    expect(reported.etaMin).toBe(200);
    await base().patch(url).set(who).send({ durationMin: 120 }).expect(409);
    await base().patch(url).set(who).send({ cargo: "Eau, 20 000 L" }).expect(200);
    const arrived = ((await base().post(`${url}/arrive`).set(who).expect(200)).body as Board).movements.find((x) => x.id === m.id)!;
    expect(arrived).toMatchObject({ status: "arrived", progress: 100, position: null });
    expect(arrived.history.map((e) => e.kind)).toEqual(["created", "departed", "report", "changed", "arrived"]);
    await base().post(`${url}/cancel`).set(who).send({ reason: "Erreur" }).expect(409);
  });

  it("annuler : motif exigé ; un mouvement annulé ne repart pas", async () => {
    const who = await bleue();
    await base().post("/api/transport/movements/TR-5/cancel").set(who).send({}).expect(400);
    const done = ((await base().post("/api/transport/movements/TR-5/cancel").set(who).send({ reason: "Citerne détournée vers Asni" }).expect(200)).body as Board).movements.find((x) => x.id === "TR-5")!;
    expect(done.status).toBe("cancelled");
    await base().post("/api/transport/movements/TR-5/depart").set(who).expect(409);
  });

  it("un traceur posé sur un véhicule du convoi donne sa position, plus récente que le dernier point", async () => {
    const su = await auth("superadmin", "m.zraib");
    // Le chauffeur partage la position de son téléphone, déclaré sur le camion VH-9 (convoi TR-1).
    await base()
      .post("/api/tracking/trackers")
      .set(su)
      .send({ source: "app", account: "n.fassi", label: "Chauffeur LOG-1", target: { kind: "vehicle", id: "VH-9" }, incidentId: SEISME })
      .expect(201);
    const before = (await board(await auth("admin"))).movements.find((x) => x.id === "TR-1")!;
    expect(before.position?.source).toBe("report");
    await base().post("/api/tracking/trackers/trk-app-n.fassi/position").set(await auth("resp_unit", "n.fassi")).send({ ll: [-7.9, 31.9] }).expect(201);
    const after = (await board(await auth("admin"))).movements.find((x) => x.id === "TR-1")!;
    expect(after.position).toMatchObject({ source: "tracker", ll: [-7.9, 31.9] });
  });

  it("ADR 0073 : un barrage fermé sur son itinéraire s'annonce à ceux qui conduisent le convoi, une fois", async () => {
    const who = await bleue();
    const securite = await auth("superadmin", "m.zraib");
    type Suivi = Movement & { route?: { id: string; name: string }; bars: { id: string; name: string; state: string }[]; road: number[][] };
    const lire = async (id: string) => (await board(who)).movements.find((x) => x.id === id) as Suivi;
    // Le ravitaillement de démonstration suit l'accès des secours : le barrage « secours seulement » le laisse passer.
    const tr4 = await lire("TR-4");
    expect(tr4).toMatchObject({ route: { id: "TRC-3", name: "Accès des secours par Asni" }, bars: [] });
    expect(tr4.road.length).toBeGreaterThan(10);

    const alertes = () => app.get(NoticesService).listFor("y.tazi").filter((n) => n.kind === "convoy");
    const barrage = (await base().post("/api/tracings").set(securite).send({ incidentId: SEISME, kind: "roadblock", rule: "closed", name: "Éboulement d'Ijoukak", points: [[-8.1408, 31.0664]] }).expect(201)).body as { id: string };
    // Prévu, il se lit sur la fiche du convoi ; personne n'est encore arrêté.
    expect((await lire("TR-4")).bars).toEqual([expect.objectContaining({ id: barrage.id, state: "planned" })]);
    expect(alertes()).toHaveLength(0);
    await base().post(`/api/tracings/${barrage.id}/place`).set(securite).expect(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(alertes()).toEqual([expect.objectContaining({ step: "barred", movementId: "TR-4", bar: "Éboulement d'Ijoukak", road: "Accès des secours par Asni", tracingId: barrage.id })]);
    // Renommé, il ne sonne pas une deuxième fois ; un autre, ouvert aux secours, ne sonne pas.
    await base().patch(`/api/tracings/${barrage.id}`).set(securite).send({ name: "Éboulement au pont d'Ijoukak" }).expect(200);
    await base().post("/api/tracings").set(securite).send({ incidentId: SEISME, kind: "roadblock", rule: "rescue", name: "Filtrage d'Asni", points: [[-7.9968, 31.2321]], active: true }).expect(201);
    await new Promise((r) => setTimeout(r, 20));
    expect(alertes()).toHaveLength(1);
    await base().post(`/api/tracings/${barrage.id}/lift`).set(securite).send({}).expect(200);
    expect((await lire("TR-4")).bars).toEqual([]);

    // L'itinéraire d'une autre opération ne se suit pas.
    await base().post("/api/transport/movements").set(who).send(nouveau({ routeId: "TRC-6" })).expect(400);
    await base().post("/api/tracings/TRC-3/lift").set(securite).send({ note: "Pont emporté" }).expect(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(alertes()).toHaveLength(2);
    expect(alertes().map((n) => (n as { step: string }).step)).toContain("road_closed");
    expect(await lire("TR-4")).toMatchObject({ route: { state: "lifted" }, bars: [], road: [] });
  });
});
