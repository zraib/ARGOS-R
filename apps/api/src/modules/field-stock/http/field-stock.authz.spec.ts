// ============================================================================
// IRIS — le stock d'un hôpital de campagne via HTTP : son responsable le tient,
// les autres le lisent, et une demande se referme quand l'article arrive
// (réponse 67, ADR 0056)
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { FieldStockView } from "@/modules/field-stock/application/field-stock.service";

type Who = readonly [role: string, username: string];
const HMC: Who = ["resp_field_hospital", "n.zerouali"];
const AVICENNE: Who = ["far_logistique", "f.alaoui"];
const PCO: Who = ["pco_logistique", "k.filali"];
const COIA: Who = ["coia", "a.berrami"];

describe("Stock d'un hôpital de campagne via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async ([role, username]: Who) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) tokens.set(key, (await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string);
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const stock = async (who: Who, fid = "FH-1", status = 200) => (await base().get(`/api/field-hospitals/${fid}/stock`).set(await as(who)).expect(status)).body as FieldStockView;
  const slip = async (who: Who, body: object, status = 201, fid = "FH-1") => (await base().post(`/api/field-hospitals/${fid}/stock/slips`).set(await as(who)).send(body).expect(status)).body as FieldStockView;
  const named = (v: FieldStockView, name: string) => v.items.find((i) => i.name === name)!;
  const short = async (fid = "FH-1") => ((await base().get(`/api/field-hospitals/${fid}/record`).set(await as(COIA)).expect(200)).body as { field: { short: number } }).field.short;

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

  it("le stock de démonstration se tient : chaque quantité est celle de son dernier bon", async () => {
    const v = await stock(HMC);
    expect(v).toMatchObject({ canKeep: true, open: true, total: 3 });
    expect(v.items[0]).toMatchObject({ name: "Sang O négatif", qty: 0, level: "out" });
    for (const i of v.items) expect(v.slips[0].rows.find((r) => r.itemId === i.id)?.after).toBe(i.qty);
    const at = v.slips.map((s) => s.at);
    expect(at).toEqual([...at].sort().reverse());
    expect(at[0] <= new Date().toISOString()).toBe(true);
    expect(await short()).toBe(v.items.filter((i) => i.level !== "ok").length);
  });

  it("les autres le lisent sans y toucher ; un compte civil ne voit pas celui d'un hôpital militaire", async () => {
    for (const who of [AVICENNE, COIA]) {
      expect((await stock(who)).canKeep).toBe(false);
      await slip(who, { kind: "count", rows: [{ itemId: "ART-1", qty: 1 }] }, 403);
    }
    await stock(PCO, "FH-1", 404);
    // Sans responsable nommé, la cellule logistique de son côté tient la fiche, et donc le stock.
    expect((await stock(PCO, "FH-4")).canKeep).toBe(true);
    expect((await stock(AVICENNE, "FH-3")).canKeep).toBe(true);
    await slip(HMC, { kind: "count", rows: [{ itemId: "ART-1", qty: 1 }] }, 403, "FH-3");
    await stock(COIA, "FH-99", 404);
  });

  it("ajoute, note, corrige et retire un article", async () => {
    const auth = await as(HMC);
    const add = await base().post("/api/field-hospitals/FH-1/stock").set(auth).send({ name: "Plasma", family: "blood", unit: "bag", low: 4, qty: 6 }).expect(201);
    const plasma = named(add.body as FieldStockView, "Plasma");
    await base().post("/api/field-hospitals/FH-1/stock").set(auth).send({ name: "plasma", family: "blood", unit: "bag", low: 4 }).expect(409);
    await base().patch(`/api/field-hospitals/FH-1/stock/${plasma.id}`).set(auth).send({ qty: 60 }).expect(400);
    await base().delete(`/api/field-hospitals/FH-1/stock/${plasma.id}`).set(auth).expect(409);
    await slip(HMC, { kind: "used", rows: [{ itemId: plasma.id, qty: 7 }] }, 409);
    const used = await slip(HMC, { kind: "used", rows: [{ itemId: plasma.id, qty: 3 }], note: "Bloc 2" });
    expect(named(used, "Plasma")).toMatchObject({ qty: 3, level: "low", usedDay: 3 });
    expect(used.slips[0]).toMatchObject({ kind: "used", note: "Bloc 2", byName: expect.stringContaining("Zerouali") });
    await base().patch(`/api/field-hospitals/FH-1/stock/${plasma.id}`).set(auth).send({ low: 2 }).expect(200);
    await slip(HMC, { kind: "sent", place: "HMC Talat N'Yaaqoub", rows: [{ itemId: plasma.id, qty: 3 }] });
    const gone = await base().delete(`/api/field-hospitals/FH-1/stock/${plasma.id}`).set(auth).expect(200);
    expect(named(gone.body as FieldStockView, "Plasma")).toBeUndefined();
  });

  it("une demande part d'un article, l'hôpital de rattachement répond, et l'arrivée la referme", async () => {
    const auth = await as(HMC);
    const blood = named(await stock(HMC), "Sang O négatif");
    const ask = { kind: "medical", urgency: "urgent", label: "Sang O négatif : 20 poches", incidentId: "INC-2616" };
    await base().post("/api/dispatch/requests").set(auth).send({ ...ask, supply: { itemId: "ART-999", qty: 20 } }).expect(404);
    await base().post("/api/dispatch/requests").set(await as(["resp_shelter", "r.tahiri"])).send({ ...ask, supply: { itemId: blood.id, qty: 20 } }).expect(404);
    const asked = await base().post("/api/dispatch/requests").set(auth).send({ ...ask, supply: { itemId: blood.id, qty: 20 } }).expect(201);
    const need = (asked.body as { requests: { id: string; label: string; level: string; supply?: object }[] }).requests.find((r) => r.label === ask.label)!;
    expect(need).toMatchObject({ level: "hospital", supply: { itemId: blood.id, qty: 20 } });

    const before = await short();
    const got = await slip(HMC, { kind: "in", place: "Hôpital Militaire Avicenne", needId: need.id, rows: [{ itemId: blood.id, qty: 18 }] });
    expect(named(got, "Sang O négatif")).toMatchObject({ qty: 18, level: "ok" });
    expect(got.received).toContain(need.id);
    expect(await short()).toBe(before - 1);
    await slip(HMC, { kind: "in", place: "Hôpital Militaire Avicenne", needId: need.id, rows: [{ itemId: blood.id, qty: 18 }] }, 409);
  });

  it("replié, il rend ce qui reste ; la fiche retirée emporte son stock", async () => {
    const admin = await as(["superadmin", "m.zraib"]);
    const made = await base().post("/api/field-hospitals").set(admin).send({ nom: "HMC d'essai", cap: 10, ll: [-8, 31] }).expect(201);
    const fid = (made.body as { fieldHospitals: { id: string; nom: string }[] }).fieldHospitals.find((f) => f.nom === "HMC d'essai")!.id;
    const add = await base().post(`/api/field-hospitals/${fid}/stock`).set(admin).send({ name: "Eau", family: "supplies", unit: "litre", low: 0, qty: 50 }).expect(201);
    const itemId = (add.body as FieldStockView).items[0].id;
    await base().patch(`/api/field-hospitals/${fid}`).set(admin).send({ statut: "closed" }).expect(200);
    await base().post(`/api/field-hospitals/${fid}/stock/slips`).set(admin).send({ kind: "in", place: "x", rows: [{ itemId, qty: 1 }] }).expect(409);
    const back = await base().post(`/api/field-hospitals/${fid}/stock/slips`).set(admin).send({ kind: "sent", place: "Avicenne", rows: [{ itemId, qty: 50 }] }).expect(201);
    expect(back.body).toMatchObject({ open: false, items: [{ qty: 0 }] });
    await base().delete(`/api/field-hospitals/${fid}`).set(admin).expect(200);
    await base().get(`/api/field-hospitals/${fid}/stock`).set(admin).expect(404);
  });
});
