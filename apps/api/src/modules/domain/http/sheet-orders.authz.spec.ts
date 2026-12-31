// ============================================================================
// IRIS — la fiche d'un incident et les ordres, une seule liste (ADR 0071)
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";

/** Conduit par le PC FAR de t.mansouri. */
const SEISME = "INC-2616";
const CRUE = "INC-2613";

interface Order {
  id: string;
  incidentId: string;
  state: string;
  label: string;
  from: { role: string };
  payload: { unitId: string };
}

describe("La fiche d'un incident et les ordres disent la même chose", () => {
  let app: INestApplication;
  let domain: DomainService;
  const base = () => request(app.getHttpServer());
  const as = async (role: string, username: string) => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return { Authorization: `Bearer ${res.body.access_token as string}` };
  };
  const coia = () => as("coia", "a.berrami");
  const far = () => as("far_chef", "t.mansouri");
  const named = (id: string) => unitsNamedOn(domain.findIncident(id)!);
  const ordersOf = async (unitId: string) =>
    ((await base().get("/api/missions?kind=order").set(await coia()).expect(200)).body.missions as Order[]).filter((m) => m.payload.unitId === unitId);
  const open = async (unitId: string) => (await ordersOf(unitId)).filter((m) => ["issued", "accepted", "in_progress"].includes(m.state));
  const declare = async (units: string[], titre: string) =>
    base()
      .post("/api/incidents")
      .set(await coia())
      .send({ type: "flood", titre, region: "Marrakech-Safi", x: 0, y: 0, ll: [-8, 31.6], sev: "low", st: "open", responders: { units, hospitals: [] } });

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ApiPipe());
    await app.init();
    domain = app.get(DomainService);
  });
  afterAll(async () => {
    await app.close();
  });

  it("cochée à la déclaration, l'unité reçoit son ordre et quitte l'incident qu'elle servait", async () => {
    expect(named(SEISME)).toContain("U3");
    const res = await declare(["U3"], "Crue du Tensift");
    expect([res.status, res.body.responders.units]).toEqual([201, ["U3"]]);
    const [order, ...others] = await open("U3");
    expect(others).toEqual([]);
    expect(order).toMatchObject({ incidentId: res.body.id, state: "issued", from: { role: "coia" }, label: `${domain.findUnit("U3")!.nom} — Crue du Tensift` });
    expect(named(SEISME)).not.toContain("U3");
    // Elle a un ordre : elle n'est plus « prête », même avant d'avoir répondu (ADR 0074).
    expect(domain.findUnit("U3")!.dispo).toBe("standby");
    // Son responsable l'apprend, et répond.
    const chef = await as("resp_unit", "n.fassi");
    expect(((await base().get("/api/missions/inbox").set(chef).expect(200)).body.missions as Order[]).map((m) => m.id)).toContain(order.id);
    await base().post(`/api/missions/${order.id}/accept`).set(chef).expect(201);
    expect(domain.findUnit("U3")!.dispo).toBe("standby");
  });

  it("décochée, elle est relevée : l'ordre s'annule et elle redevient disponible", async () => {
    const id = (await declare(["U6"], "Crue de l'Ourika")).body.id as string;
    const [order] = await open("U6");
    await base().patch(`/api/incidents/${id}`).set(await coia()).send({ titre: "Crue de l'Ourika, décrue", responders: { units: [], hospitals: [] } }).expect(200);
    expect((await ordersOf("U6")).find((m) => m.id === order.id)).toMatchObject({ state: "cancelled", reason: `Retirée de la fiche de ${id}.` });
    expect([named(id), domain.findUnit("U6")!.dispo]).toEqual([[], "ready"]);
  });

  it("garder la même liste ne redonne pas d'ordre", async () => {
    const id = (await declare(["U6"], "Crue de l'Ourika, reprise")).body.id as string;
    await base().patch(`/api/incidents/${id}`).set(await coia()).send({ sev: "high", responders: { units: ["U6"], hospitals: ["H1"] } }).expect(200);
    expect(await open("U6")).toHaveLength(1);
    expect(domain.findIncident(id)!.responders).toMatchObject({ units: ["U6"], hospitals: ["H1"] });
  });

  it("le PC FAR ne prend ni ne retire une unité affectée par le COIA : 409, et rien n'a bougé", async () => {
    await base().post("/api/missions").set(await coia()).send({ incidentId: SEISME, label: "Renfort", to: { role: "resp_unit", entity: "U4" }, payload: { kind: "order", unitId: "U4" } }).expect(201);
    const before = domain.findIncident(SEISME)!;
    const [titre, units] = [before.titre, named(SEISME)];
    expect(units).toContain("U4");
    const patch = async (list: string[]) => base().patch(`/api/incidents/${SEISME}`).set(await far()).send({ titre: "Autre titre", responders: { ...before.responders, units: list } });
    const sans = await patch(units.filter((u) => u !== "U4"));
    expect([sans.status, sans.body.message]).toEqual([409, expect.stringContaining("niveau au-dessus")]);
    const [occupee] = await open("U6");
    const avec = await patch([...units, "U6"]);
    expect([avec.status, occupee.incidentId === SEISME]).toEqual([409, false]);
    expect([domain.findIncident(SEISME)!.titre, named(SEISME), (await open("U6"))[0].id]).toEqual([titre, units, occupee.id]);
  });

  it("affectée par un ordre, la fiche la nomme ; l'ordre fini, elle ne la nomme plus", async () => {
    expect(named(CRUE)).not.toContain("U5");
    const order = (await base().post("/api/missions").set(await coia()).send({ incidentId: CRUE, label: "Pompage", to: { role: "resp_unit", entity: "U5" }, payload: { kind: "order", unitId: "U5" } }).expect(201)).body as Order;
    expect(named(CRUE)).toContain("U5");
    await base().post(`/api/missions/${order.id}/cancel`).set(await coia()).send({ reason: "Plus nécessaire" }).expect(201);
    expect(named(CRUE)).not.toContain("U5");
  });

  it("sur un sous-incident, c'est la même règle ; le sous-incident retiré, l'unité reste à l'opération", async () => {
    const path = `/api/incidents/${CRUE}/sub-incidents`;
    const res = await base().post(path).set(await coia()).send({ type: "road_cut", sev: "low", responders: { units: ["U5"], hospitals: [] } }).expect(201);
    expect((await open("U5"))[0]).toMatchObject({ incidentId: CRUE });
    expect(domain.findIncident(CRUE)!.responders?.units ?? []).not.toContain("U5");
    await base().delete(`${path}/${res.body.subIncidents.at(-1).id}`).set(await coia()).expect(200);
    expect(domain.findIncident(CRUE)!.responders?.units).toContain("U5");
    expect(await open("U5")).toHaveLength(1);
  });

  it("une unité inconnue ne se déclare pas (400)", async () => {
    const count = domain.listIncidents().length;
    expect((await declare(["U999"], "Crue test")).status).toBe(400);
    expect(domain.listIncidents()).toHaveLength(count);
  });
});
