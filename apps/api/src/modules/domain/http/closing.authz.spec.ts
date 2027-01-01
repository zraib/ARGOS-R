// ============================================================================
// IRIS — une opération se ferme sans rien oublier (ADR 0061), via HTTP
//
// La fuite de chlore de Casablanca est jouée par ceux qui la conduisent : une
// unité arrivée, une autre pas encore partie, un barrage en place, un abri plein,
// un convoi qui roule. Puis on clôt, et on relit ce que chacun trouve.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { StandingItem } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";

const FUITE = "INC-2612";
const COIA = ["coia", "a.berrami"] as const;
const MI = ["interieur", "s.guerraoui"] as const;
const FAR = ["far_chef", "t.mansouri"] as const;
const PCT = ["pct_chef", "s.bennani"] as const;
const TERRAIN = ["pct_operations", "h.mernissi"] as const;
const OPS = ["pct_operations", "h.mernissi"] as const;
const U3 = ["resp_unit", "n.fassi"] as const;
const ABRI = ["resp_shelter", "r.tahiri"] as const;
type Who = readonly [string, string];

describe("La clôture d'une opération via HTTP", () => {
  let app: INestApplication;
  let domain: DomainService;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async ([role, username]: Who) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const send = async (who: Who, path: string, body: object, status: number) => {
    const res = await base().post(`/api${path}`).set(await as(who)).send(body);
    expect([path, res.status, res.status === status ? "" : res.body.message]).toEqual([path, status, ""]);
    return res.body;
  };
  const read = async (who: Who, path: string, status = 200) => (await base().get(`/api${path}`).set(await as(who)).expect(status)).body;
  const standing = async (who: Who) => (await read(who, `/incidents/${FUITE}/standing`)) as StandingItem[];
  const lines = (items: StandingItem[], fate: string) => items.filter((e) => e.fate === fate).map((e) => `${e.kind} ${e.id}`);
  const bells = (matricule: string) => app.get(NoticesService).listFor(matricule);
  const posture = (id: string) => domain.findUnit(id)?.dispo;
  const order = (unitId: string) => ({ incidentId: FUITE, label: "Confinement du quai", to: { role: "resp_unit", entity: unitId }, payload: { kind: "order", unitId } });
  const barrage = { incidentId: FUITE, kind: "roadblock", rule: "closed", name: "Porte 4 du port", points: [[-7.6, 33.6]] };
  const convoi = { incidentId: FUITE, origin: { label: "Casablanca", ll: [-7.62, 33.58] }, destination: { label: "Port", ll: [-7.6, 33.6] }, durationMin: 30 };

  let arrived = "";
  let absent = "";
  let need = "";
  let besoinAbri = "";
  let porte = "";
  let point = "";
  let blesse = "";
  let roulant = "";
  let annonce = "";

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    domain = app.get(DomainService);
    app.get(UsersService).create("superadmin", "test", { matricule: "essai.pco", nom: "Amine Tazi", roles: ["pco_logistique"], assignments: { region: "Casablanca-Settat" } });

    await send(COIA, `/incidents/${FUITE}/command`, { far: { chef: "t.mansouri", logistique: "f.alaoui" }, tactical: { chef: "s.bennani", operations: "h.mernissi" } }, 200);
    arrived = (await send(COIA, "/missions", order("U3"), 201)).id;
    await send(U3, `/missions/${arrived}/accept`, {}, 201);
    await send(U3, `/missions/${arrived}/milestone`, { key: "on_site" }, 201);
    absent = (await send(COIA, "/missions", order("U5"), 201)).id;
    need = (await send(PCT, "/dispatch/needs", { kind: "logistics", urgency: "high", label: "Masques et cartouches", incidentId: FUITE, to: "military" }, 201)).needs.find(
      (n: { label: string }) => n.label === "Masques et cartouches",
    ).id;
    await base().patch("/api/shelters/AB-01").set(await as(["admin", "h.alami"])).send({ incidentId: FUITE }).expect(200);
    besoinAbri = (await send(ABRI, "/dispatch/requests", { kind: "logistics", urgency: "high", label: "Soixante couvertures", incidentId: FUITE }, 201)).requests.find(
      (n: { label: string }) => n.label === "Soixante couvertures",
    ).id;
    porte = (await send(PCT, "/tracings", { ...barrage, active: true }, 201)).id;
    await send(PCT, "/tracings", { ...barrage, name: "Porte 5 du port" }, 201);
    const triage = await send(OPS, "/triage/points", { name: "Quai 12", incidentId: FUITE }, 201);
    point = triage.points.find((p: { name: string }) => p.name === "Quai 12").id;
    blesse = (await send(OPS, "/triage/victims", { tag: "CL-1", color: "yellow", pointId: point }, 201)).victims.find((v: { tag: string }) => v.tag === "CL-1").id;
    roulant = (await send(COIA, "/transport/movements", { ...convoi, label: "Relève du quai", depart: true }, 201)).movements.find((m: { label: string }) => m.label === "Relève du quai").id;
    await send(COIA, "/transport/movements", { ...convoi, label: "Second convoi" }, 201);
  }, 60_000);
  afterAll(async () => {
    await app.close();
  });

  it("l'opération dit ce qui l'empêche de se fermer, ce qui finira avec elle et ce qui restera", async () => {
    const all = await standing(COIA);
    expect(all.filter((e) => e.fate === "blocks")).toEqual([expect.objectContaining({ kind: "wounded", label: "Quai 12", count: 1 })]);
    expect(lines(all, "ends")).toEqual(expect.arrayContaining(["unit U3", "unit U5", `request ${need}`]));
    expect(all.filter((e) => e.fate === "ends").map((e) => e.label)).toEqual(expect.arrayContaining(["Second convoi", "Porte 5 du port"]));
    expect(lines(all, "stays")).toEqual([`request ${besoinAbri}`, `convoy ${roulant}`, `tracing ${porte}`, "shelter AB-01"]);
    // Un barrage militaire se lève avant que le PC FAR se retire.
    expect(all.filter((e) => e.beforeFarEnds).map((e) => e.id)).toEqual([porte]);
  });

  it("un collaborateur civil y lit les blessés et l'abri, pas les unités militaires ; hors de sa région, on ne la lit pas", async () => {
    const mi = await standing(MI);
    expect(mi.map((e) => e.kind)).toEqual(expect.arrayContaining(["wounded", "tracing", "shelter"]));
    // Les deux unités de la Protection civile, elles, sont à eux.
    expect(mi.filter((e) => e.kind === "unit" || e.kind === "convoy").map((e) => e.id)).toEqual(["U7", "U8"]);
    expect(mi.map((e) => e.id)).not.toContain(need);
    await read(["wali", "w.marrakech"], `/incidents/${FUITE}/standing`, 404);
  });

  it("on ne clôt pas tant qu'un blessé attend, ni tant qu'un corps n'a pas de morgue", async () => {
    await send(PCT, `/incidents/${FUITE}/closure/proposal`, { note: "Nuage dissipé" }, 200);
    const triage = await send(OPS, "/triage/victims", { tag: "CL-2", color: "black", pointId: point }, 201);
    const mort = triage.victims.find((v: { tag: string }) => v.tag === "CL-2").id;
    const refused = await base().post(`/api/incidents/${FUITE}/closure`).set(await as(COIA)).send({}).expect(409);
    expect(refused.body.message).toContain("1 blessé en attente au point « Quai 12 », 1 corps sans morgue au point « Quai 12 »");
    expect(domain.findIncident(FUITE)?.st).not.toBe("closed");
    await send(OPS, `/triage/victims/${blesse}/move`, { move: "release" }, 200);
    await send(OPS, `/triage/victims/${mort}/morgue`, { mid: "M1" }, 200);
  });

  it("ni tant que des gens sont sans abri : on les oriente, et l'abri les attend encore après la clôture", async () => {
    const maison = { incidentId: FUITE, kind: "housing", building: "Immeuble du quai", zone: "Roches Noires", ll: [-7.58, 33.6], grade: 4, habitability: "no", displaced: 9 };
    const fiche = (await send(TERRAIN, "/damage", maison, 201)).assessments[0].id as string;
    expect((await standing(COIA)).filter((e) => e.fate === "blocks")).toEqual([expect.objectContaining({ kind: "homeless", id: fiche, count: 9 })]);
    const refused = await base().post(`/api/incidents/${FUITE}/closure`).set(await as(COIA)).send({}).expect(409);
    expect(refused.body.message).toContain("9 personnes sans abri (Immeuble du quai, Roches Noires)");
    annonce = (await send(TERRAIN, "/arrivals", { incidentId: FUITE, shelterId: "AB-01", damageId: fiche, from: "Immeuble du quai", people: 9 }, 201)).arrivals[0].id;
    const left = await standing(COIA);
    expect(left.filter((e) => e.fate === "blocks")).toEqual([]);
    expect(left).toContainEqual(expect.objectContaining({ kind: "arriving", fate: "stays", id: "AB-01", count: 9 }));
  });

  it("close, elle relève ses unités, retire ce qui n'avait pas commencé, et laisse le reste", async () => {
    await send(COIA, `/incidents/${FUITE}/closure`, { note: "Bravo à tous" }, 200);
    expect(lines(await standing(COIA), "ends")).toEqual([]);
    const missions = (await read(COIA, `/missions?incidentId=${FUITE}`)).missions as { id: string; state: string; reason?: string }[];
    expect(missions.find((m) => m.id === arrived)).toMatchObject({ state: "completed", reason: "Opération close." });
    expect(missions.find((m) => m.id === absent)).toMatchObject({ state: "cancelled", reason: "Opération close." });
    // L'unité que la fiche nommait sans ordre est rendue aussi ; la fiche garde la trace de son passage.
    expect(["U3", "U5", "U7"].map(posture)).toEqual(["ready", "ready", "ready"]);
    expect(domain.findIncident(FUITE)?.responders?.units).toContain("U7");
    const needs = (await read(COIA, "/dispatch/needs")).needs as { id: string; status: string }[];
    expect([need, besoinAbri].map((id) => needs.find((n) => n.id === id)?.status)).toEqual(["cancelled", "open"]);
    const moves = (await read(COIA, "/transport/movements")).movements as { label: string; status: string }[];
    expect(["Relève du quai", "Second convoi"].map((l) => moves.find((m) => m.label === l)?.status)).toEqual(["en_route", "cancelled"]);
    const points = (await read(OPS, "/triage")).points as { name: string; open: boolean }[];
    expect(points.find((p) => p.name === "Quai 12")?.open).toBe(false);
  });

  it("chaque responsable l'apprend une fois, avec le mot de celui qui a clos", async () => {
    for (const [who, entity] of [["n.fassi", "U3"], ["r.tahiri", "AB-01"]]) {
      expect(bells(who)[0]).toMatchObject({ kind: "command", step: "closed", incidentId: FUITE, note: "Bravo à tous", about: expect.arrayContaining([entity]) });
      expect(bells(who).filter((n) => n.kind === "command" && n.step === "closed")).toHaveLength(1);
      expect(bells(who).filter((n) => n.kind === "order" && n.step === "released")).toEqual([]);
    }
  });

  it("on n'y envoie plus personne ; l'abri, lui, est encore servi", async () => {
    const refused = await base().post("/api/missions").set(await as(COIA)).send(order("U3")).expect(409);
    expect(refused.body.message).toContain("est clos");
    await send(COIA, `/transport/movements/${roulant}/arrive`, {}, 200);
  });

  it("le PC FAR se retire une fois son barrage levé, et la demande de l'abri trouve encore quelqu'un", async () => {
    await send(FAR, `/incidents/${FUITE}/command/end-proposal`, { note: "Tout est rendu" }, 200);
    const refused = await base().post(`/api/incidents/${FUITE}/command/end`).set(await as(COIA)).send({}).expect(409);
    expect(refused.body.message).toContain("« Porte 4 du port »");
    await send(PCT, `/tracings/${porte}/lift`, {}, 200);
    await send(COIA, `/incidents/${FUITE}/command/end`, {}, 200);
    expect((await standing(COIA)).map((e) => e.kind)).toEqual(["request", "shelter", "arriving"]);
    // Arrivés et inscrits, ils ne sont plus attendus.
    await send(ABRI, "/shelters/AB-01/families", { head: "Brahim Oubella", people: 9, arrivalId: annonce }, 201);
    await send(["pco_logistique", "essai.pco"], `/dispatch/needs/${besoinAbri}/settle`, { note: "Livrées ce matin" }, 200);
    expect(bells("r.tahiri")[0]).toMatchObject({ kind: "means_answered", outcome: "settled" });
  });

  it("elle s'archive quand plus rien ne sert pour elle", async () => {
    const archive = async (status: number) => (await base().patch(`/api/incidents/${FUITE}`).set(await as(["strategic", "r.idrissi"])).send({ archived: true }).expect(status)).body;
    expect((await archive(409)).message).toContain(domain.findShelter("AB-01")?.nom);
    await base().patch("/api/shelters/AB-01").set(await as(["admin", "h.alami"])).send({ incidentId: "" }).expect(200);
    expect((await archive(200)).archived).toBe(true);
  });
});
