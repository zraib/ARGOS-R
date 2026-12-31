// ============================================================================
// IRIS — avant et après le PC FAR (ADR 0063), via HTTP
//
// La même fuite de chlore, encore en cours : le PC opérationnel y trie les
// blessés tant qu'aucun PC FAR ne la conduit, le lui remet quand il arrive, et
// la reprend quand il se retire, sans qu'un militaire y reste sans chef.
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
/** Un second incident de la région, confié au même PC FAR. */
const AUTRE = "INC-2613";
const COIA = ["coia", "a.berrami"] as const;
const FAR = ["far_chef", "t.mansouri"] as const;
const PCT = ["pct_chef", "s.bennani"] as const;
const OPS = ["pct_operations", "h.mernissi"] as const;
const PCO = ["pco_operations", "essai.pco"] as const;
const U3 = ["resp_unit", "n.fassi"] as const;
type Who = readonly [string, string];
type Need = { id: string; label: string; status: string; level: string };

describe("Le retrait du PC FAR via HTTP", () => {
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
  const read = async (who: Who, path: string) => (await base().get(`/api${path}`).set(await as(who)).expect(200)).body;
  const held = async (who: Who, incidentId = FUITE) => (await read(who, `/incidents/${incidentId}/standing?of=far`)) as StandingItem[];
  const lines = (items: StandingItem[], fate: string) => items.filter((e) => e.fate === fate).map((e) => `${e.kind} ${e.label}`);
  const bells = (matricule: string) => app.get(NoticesService).listFor(matricule);
  const posture = (id: string) => domain.findUnit(id)?.dispo;
  const order = (unitId: string) => ({ incidentId: FUITE, label: "Confinement du quai", to: { role: "resp_unit", entity: unitId }, payload: { kind: "order", unitId } });
  const barrage = { incidentId: FUITE, kind: "roadblock", rule: "closed", name: "Porte 4 du port", points: [[-7.6, 33.6]] };
  const convoi = { incidentId: FUITE, origin: { label: "Casablanca", ll: [-7.62, 33.58] }, destination: { label: "Port", ll: [-7.6, 33.6] }, durationMin: 30 };
  const ask = async (who: Who, label: string) =>
    ((await send(who, "/dispatch/needs", { kind: "logistics", urgency: "high", label, incidentId: FUITE, to: "military" }, 201)).needs as Need[]).find((n) => n.label === label)!.id;
  const needs = async () => new Map(((await read(COIA, "/dispatch/needs")).needs as Need[]).map((n) => [n.id, n]));
  const opens = async (who: Who) => ((await read(who, "/triage")).opensFor as { id: string }[]).map((p) => p.id);

  let point = "";
  let porte = "";
  let duPct = "";
  let duPco = "";

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    domain = app.get(DomainService);
    app.get(UsersService).create("superadmin", "test", { matricule: "essai.pco", nom: "Amine Tazi", roles: ["pco_operations"], assignments: { region: "Casablanca-Settat" } });
  }, 60_000);
  afterAll(async () => {
    await app.close();
  });

  it("sans PC FAR, le PC opérationnel trie dans sa région", async () => {
    expect(await opens(PCO)).toContain(FUITE);
    point = (await send(PCO, "/triage/points", { name: "Quai 12", incidentId: FUITE }, 201)).points.find((p: { name: string }) => p.name === "Quai 12").id;
    await send(PCO, "/triage/victims", { tag: "CL-1", color: "yellow", pointId: point }, 201);
  });

  it("le PC FAR activé, il le remet aux militaires, et le suit", async () => {
    await send(COIA, `/incidents/${FUITE}/command`, { far: { chef: "t.mansouri", logistique: "f.alaoui" }, tactical: { chef: "s.bennani", operations: "h.mernissi" } }, 200);
    expect(await opens(PCO)).not.toContain(FUITE);
    const refused = await base().post("/api/triage/victims").set(await as(PCO)).send({ tag: "CL-2", color: "green", pointId: point }).expect(403);
    expect(refused.body.message).toBe("Le PC FAR tient le tri de cette opération.");
    await send(OPS, "/triage/victims", { tag: "CL-2", color: "green", pointId: point }, 201);
    const seen = (await read(PCO, "/triage")).victims as { tag: string; gestures: string[] }[];
    expect(["CL-1", "CL-2"].map((tag) => seen.find((v) => v.tag === tag)?.gestures)).toEqual([[], []]);
  });

  it("le COIA lit ce que son retrait entraîne ; un barrage militaire le retient", async () => {
    const mission = (await send(COIA, "/missions", order("U3"), 201)).id;
    await send(U3, `/missions/${mission}/accept`, {}, 201);
    await send(U3, `/missions/${mission}/milestone`, { key: "on_site" }, 201);
    await send(COIA, "/missions", order("U5"), 201);
    duPct = await ask(PCT, "Masques et cartouches");
    duPco = await ask(PCO, "Un groupe électrogène");
    porte = (await send(PCT, "/tracings", { ...barrage, active: true }, 201)).id;
    await send(COIA, "/transport/movements", { ...convoi, label: "Relève du quai" }, 201);
    await send(PCO, "/transport/movements", { ...convoi, label: "Eau potable" }, 201);

    const all = await held(COIA);
    expect(lines(all, "blocks")).toEqual(["tracing Porte 4 du port"]);
    expect(lines(all, "ends")).toEqual(expect.arrayContaining(["request Masques et cartouches", "convoy Relève du quai"]));
    // Le groupement de la Protection civile et le convoi du PC opérationnel ne sont pas à lui.
    expect(all.filter((e) => e.kind === "unit").map((e) => e.id)).toEqual(expect.arrayContaining(["U3", "U5"]));
    expect(all.map((e) => e.id)).not.toContain("U7");
    expect(all.map((e) => e.label)).not.toContain("Eau potable");
    expect(lines(all, "stays")).toEqual(["wounded Quai 12", "request Un groupe électrogène"]);

    await send(FAR, `/incidents/${FUITE}/command/end-proposal`, { note: "Nuage dissipé" }, 200);
    const refused = await base().post(`/api/incidents/${FUITE}/command/end`).set(await as(COIA)).send({}).expect(409);
    expect(refused.body.message).toContain("« Porte 4 du port »");
    expect(posture("U3")).toBe("deployed");
    await send(PCT, `/tracings/${porte}/lift`, {}, 200);

    // Ce qu'il tient dans une autre opération s'y lit aussi, nommée.
    await send(COIA, `/incidents/${AUTRE}/command`, { leadId: FUITE }, 200);
    await send(COIA, "/transport/movements", { ...convoi, incidentId: AUTRE, label: "Renfort" }, 201);
    expect(lines(await held(COIA), "ends")).toContain(`convoy Renfort · ${AUTRE}`);
    expect(lines(await held(COIA, AUTRE), "ends")).toContain("convoy Renfort");
  });

  it("il se retire avec ses unités ; ce qu'un civil attend passe au COIA", async () => {
    await send(COIA, `/incidents/${FUITE}/command/end`, {}, 200);
    expect(["U3", "U5", "U7"].map(posture)).toEqual(["ready", "ready", "deployed"]);
    const sheet = domain.findIncident(FUITE)!;
    expect([sheet.st, sheet.responders?.units?.includes("U7"), sheet.responders?.units?.includes("U3")]).toEqual(["prog", true, false]);
    const queue = await needs();
    expect(queue.get(duPct)?.status).toBe("cancelled");
    expect(queue.get(duPco)).toMatchObject({ status: "open", level: "coia" });
    const moves = (await read(COIA, "/transport/movements")).movements as { label: string; status: string }[];
    expect(["Relève du quai", "Renfort", "Eau potable"].map((l) => moves.find((m) => m.label === l)?.status)).toEqual(["cancelled", "cancelled", "planned"]);
    expect(domain.findIncident(AUTRE)?.command?.far?.ended).toBeDefined();
    expect((await held(COIA)).filter((e) => e.fate !== "stays")).toEqual([]);
  });

  it("chacun l'apprend : les officiers et les unités qu'ils sont relevés, les civils qu'ils reprennent", async () => {
    const news = (matricule: string) => bells(matricule).filter((n) => n.kind === "command" && n.incidentId === FUITE)[0];
    expect(["essai.pco", "s.guerraoui", "t.mansouri", "n.fassi"].map((m) => news(m)).map((n) => n.kind === "command" && n.step)).toEqual(["handed_over", "handed_over", "ended", "ended"]);
    expect(news("n.fassi")).toMatchObject({ about: ["U3"] });
  });

  it("le PC opérationnel reprend le tri et mène l'opération à sa clôture", async () => {
    const seen = (await read(PCO, "/triage")).victims as { id: string; tag: string }[];
    const blesses = seen.filter((x) => x.tag.startsWith("CL-"));
    expect(blesses).toHaveLength(2);
    for (const { id } of blesses) await send(PCO, `/triage/victims/${id}/move`, { move: "release" }, 200);
    await send(PCO, `/incidents/${FUITE}/closure/proposal`, { note: "Quai rendu au port" }, 200);
    await send(COIA, `/incidents/${FUITE}/closure`, {}, 200);
    expect([domain.findIncident(FUITE)?.st, posture("U7")]).toEqual(["closed", "ready"]);
  });
});
