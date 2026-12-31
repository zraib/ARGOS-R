// ============================================================================
// Un mort a un chemin, d'où qu'il parte (ADR 0070) — bout en bout, via HTTP.
//
// Hôpital de campagne, hôpital, point de tri : le corps va à une morgue, qui en
// est prévenue ; le décès compte dans le bilan de l'opération ; le lit se libère.
// ============================================================================

import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { ClosingService } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { NoticesService } from "@/modules/realtime/notices.service";

const SEISME = "INC-2616";
type Row = Record<string, unknown> & { id: string };

describe("Décès — de l'établissement ou du terrain à la morgue", () => {
  let app: INestApplication;
  let domain: DomainService;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (role: string, username: string) => {
    if (!tokens.has(username)) tokens.set(username, (await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string);
    return { Authorization: `Bearer ${tokens.get(username)}` };
  };
  const HMC = () => as("resp_field_hospital", "n.zerouali");
  const DIRECTEUR = () => as("resp_hospital", "s.moutaouakil");
  const MORGUE = () => as("resp_morgue", "j.bouzid");
  const OPS = () => as("pct_operations", "z.lahlou");
  const notices = (matricule: string) => app.get(NoticesService).listFor(matricule);
  const bilan = () => domain.listVictims(SEISME);
  const occupation = async () => ((await base().get("/api/field-hospitals/FH-1/record").set(await HMC()).expect(200)).body as { field: { occ: number } }).field.occ;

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

  it("l'hôpital de campagne annonce le décès : la morgue l'apprend, le bilan le compte, le lit se libère, la réception revient à celui qui a confié le corps", async () => {
    const [avant, morts] = [await occupation(), bilan().filter((v) => v.kind === "dead").length];
    const rec = (await base().post("/api/field-hospitals/FH-1/deceased").set(await HMC()).send({ mid: "M3", incidentId: SEISME, military: true, lastName: "Naji", note: "Choc hémorragique" }).expect(201)).body as Row;
    expect(rec).toMatchObject({ mid: "M3", pendingReceipt: true, origin: { kind: "field_hospital", id: "FH-1" }, lastName: "Naji" });
    const victime = bilan().find((v) => v.recordId === rec.id);
    expect(victime).toMatchObject({ kind: "dead", military: true, morgueId: "M3" });
    expect(bilan().filter((v) => v.kind === "dead")).toHaveLength(morts + 1);
    expect(await occupation()).toBe(avant - 1);
    expect(notices("j.bouzid")[0]).toMatchObject({ kind: "body", step: "announced", recordId: rec.id, morgueId: "M3", incidentId: SEISME, about: ["M3"] });
    expect(JSON.stringify(notices("j.bouzid")[0])).not.toContain("Naji");
    // Il retrouve le nom de son patient dans le registre, tant que le corps est en route et après.
    const vu = ((await base().get("/api/morgues/registry").set(await HMC()).expect(200)).body as Row[]).find((r) => r.id === rec.id);
    expect(vu).toMatchObject({ lastName: "Naji" });
    await base().post(`/api/morgues/M3/records/${rec.id}/receive`).set(await MORGUE()).expect(201);
    expect(notices("n.zerouali")[0]).toMatchObject({ kind: "body", step: "received", recordId: rec.id });
    // Un civil ne lit ni la victime ni le dossier d'un militaire.
    const civil = await as("pco_operations", "o.chraibi");
    expect((await base().get(`/api/incidents/${SEISME}/victims`).set(civil).expect(200)).body.some((v: Row) => v.id === victime!.id)).toBe(false);
  });

  it("chacun annonce chez lui, et pour ce qu'il voit", async () => {
    const corps = { mid: "M3" };
    await base().post("/api/field-hospitals/FH-2/deceased").set(await HMC()).send(corps).expect(403);
    // FH-1 a son responsable : le PC FAR lit, il n'annonce pas à sa place.
    await base().post("/api/field-hospitals/FH-1/deceased").set(await as("far_chef", "t.mansouri")).send(corps).expect(403);
    await base().post("/api/hospitals/H2/deceased").set(await HMC()).send(corps).expect(403);
    await base().post("/api/field-hospitals/FH-1/deceased").set(await HMC()).send({ ...corps, incidentId: "INC-0" }).expect(404);
    await base().post("/api/field-hospitals/FH-1/deceased").set(await HMC()).send({ mid: "M-0" }).expect(404);
    // Les pertes militaires se comptent du côté militaire.
    const civil = domain.listHospitals().find((h) => domain.sideOf("hospital", h.id) === "civil")!;
    await base().post(`/api/hospitals/${civil.id}/deceased`).set(await as("pco_logistique", "k.filali")).send({ ...corps, military: true }).expect(403);
  });

  it("un blessé suivi au tri : le point confie le corps d'un mort, l'hôpital celui de son patient ; un corps qui attend retient la clôture", async () => {
    const ops = await OPS();
    const tableau = async () => (await base().get("/api/triage").set(ops).expect(200)).body as { victims: (Row & { color: string; stage: string; pointId: string; gestures: string[] })[] };
    const attend = async () => (await app.get(ClosingService).standing(SEISME)).filter((s) => s.kind === "body").reduce((n, s) => n + (s.count ?? 0), 0);
    const mort = (await tableau()).victims.find((v) => v.color === "black" && v.stage === "site" && v.gestures.includes("entrust"))!;
    const avant = await attend();
    expect(avant).toBeGreaterThan(0);
    await base().post(`/api/triage/victims/${mort.id}/morgue`).set(ops).send({ mid: "M3", sex: "m" }).expect(200);
    expect(await attend()).toBe(avant - 1);
    expect((await tableau()).victims.find((v) => v.id === mort.id)).toMatchObject({ stage: "morgue", body: { id: "M3" }, gestures: [] });
    expect(notices("j.bouzid")[0]).toMatchObject({ kind: "body", step: "announced" });
    expect(bilan().some((v) => v.kind === "dead" && v.recordId === notices("j.bouzid").flatMap((n) => (n.kind === "body" ? [n.recordId] : []))[0])).toBe(true);
    // La chaîne de prise en charge montre le corps parti du point vers la morgue.
    const chaine = (await base().get(`/api/incidents/${SEISME}/care-chain`).set(ops).expect(200)).body as { flows: { from: string; to: string; coming: number }[] };
    expect(chaine.flows).toContainEqual(expect.objectContaining({ from: `point:${mort.pointId}`, to: "morgue:M3", coming: 1 }));

    const patient = ((await base().get("/api/triage").set(await DIRECTEUR()).expect(200)).body as { victims: (Row & { stage: string; gestures: string[] })[] }).victims.find((v) => v.stage === "hospital" && v.gestures.includes("entrust"));
    if (patient) {
      await base().post(`/api/triage/victims/${patient.id}/morgue`).set(ops).send({ mid: "M3" }).expect(409);
      await base().post(`/api/triage/victims/${patient.id}/morgue`).set(await DIRECTEUR()).send({ mid: "M3" }).expect(200);
    }
  });
});
