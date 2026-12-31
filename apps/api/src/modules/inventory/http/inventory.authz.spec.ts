// ============================================================================
// IRIS — journal des mouvements de stock via HTTP : qui lit, qui inscrit, sur
// quel parc, et ce que devient le stock
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

interface Movement {
  id: string;
  type: string;
  cause: string | null;
  itemId: string;
  unitId: string;
  qty: number;
  delta: number;
  stockAfter: number;
  toUnitId: string | null;
  toItemId: string | null;
  from: string;
  to: string;
  incidentId: string | null;
  note: string;
  by: string;
  seeded?: boolean;
}
interface Board {
  parks: { unitId: string; name: string }[];
  movements: Movement[];
  total: number;
  canRecord: boolean;
  park: string | null;
}
interface Item {
  id: string;
  desig: string;
  stock: number;
  unitId: string;
}

describe("Journal des mouvements de stock — droits, parc et stock via HTTP", () => {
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
  const parc = () => auth("resp_equipment", "resp.parc.u2");
  const board = async (who: Record<string, string>) => (await base().get("/api/inventory/movements").set(who).expect(200)).body as Board;
  const items = async (unitId: string) =>
    (await base().get(`/api/equipment-parks/${unitId}/items`).set(await auth("admin")).expect(200)).body as Item[];
  const stockOf = async (unitId: string, itemId: string) => (await items(unitId)).find((i) => i.id === itemId)?.stock;
  const inscrire = async (who: Record<string, string>, body: Record<string, unknown>, status = 201) =>
    (await base().post("/api/inventory/movements").set(who).send(body).expect(status)).body as Board;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    // Un Responsable Équipement qui répond du parc du 3e Bataillon du Génie (U2).
    app.get(UsersService).create("superadmin", "test", {
      matricule: "resp.parc.u2",
      nom: "Fikri",
      roles: ["resp_equipment"],
      assignments: { equipment: "U2" },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401 ; le catalogue ne sert plus de mouvements", async () => {
    await base().get("/api/inventory/movements").expect(401);
    await base().post("/api/inventory/movements").send({}).expect(401);
    const catalog = await base().get("/api/catalog").set(await auth("admin")).expect(200);
    expect(catalog.body).not.toHaveProperty("movements");
    expect(Array.isArray(catalog.body.equipment)).toBe(true);
  });

  it("lecture : les rôles qui voient l'inventaire ; les autres reçoivent 403", async () => {
    for (const role of ["admin", "coia", "far_chef", "far_logistique", "pct_chef", "pct_operations", "pct_logistique", "pct_securite", "resp_unit", "resp_equipment"]) {
      const res = await base().get("/api/inventory/movements").set(await auth(role)).expect(200);
      expect(Array.isArray(res.body.movements)).toBe(true);
    }
    // Ceux qui engagent les moyens civils lisent les parcs des unités civiles, et eux seuls.
    for (const role of ["wali", "pco_operations", "pco_logistique"]) {
      const res = await base().get("/api/inventory/movements").set(await auth(role)).expect(200);
      expect((res.body.parks as { unitId: string }[]).map((p) => p.unitId).sort()).toEqual(["U1", "U11", "U13", "U14", "U15", "U7", "U8"]);
    }
    for (const role of ["strategic", "interieur", "pco_technique", "resp_hospital", "resp_shelter", "resp_morgue"]) {
      await base().get("/api/inventory/movements").set(await auth(role)).expect(403);
    }
  });

  it("le journal de démonstration explique les stocks d'aujourd'hui, du plus récent au plus ancien", async () => {
    const b = await board(await auth("admin"));
    expect(b.movements.slice(0, 2).map((m) => m.id)).toEqual(["MV-4471", "MV-4470"]);
    const tentes = b.movements.find((m) => m.id === "MV-4471")!;
    expect(tentes).toMatchObject({ type: "out", itemId: "EQ-1031", qty: 12, delta: -12, stockAfter: 46, incidentId: "INC-2616", to: "HMC Amizmiz" });
    expect(tentes).not.toHaveProperty("seeded");
    expect(b.movements.find((m) => m.id === "MV-4469")).toMatchObject({ type: "adjust", cause: "count", stockAfter: 1 });
    expect(b.total).toBe(b.movements.length);
  });

  it("les droits sont dits à l'écran : l'administration et la logistique inscrivent partout, le parc chez lui, les autres lisent", async () => {
    for (const role of ["admin", "pct_logistique"]) expect(await board(await auth(role))).toMatchObject({ canRecord: true, park: null });
    expect(await board(await parc())).toMatchObject({ canRecord: true, park: "U2" });
    expect((await board(await parc())).parks).toContainEqual({ unitId: "U2", name: "3e Bataillon du Génie", held: true });
    for (const role of ["far_operations", "resp_unit", "pct_securite"]) {
      expect(await board(await auth(role))).toMatchObject({ canRecord: false, park: null });
      await inscrire(await auth(role), { type: "in", itemId: "EQ-1094", qty: 1, place: "Base" }, 403);
    }
  });

  it("une sortie du parc fait baisser son stock et s'inscrit au nom du compte", async () => {
    const before = (await stockOf("U2", "EQ-1094"))!;
    const b = await inscrire(await parc(), { type: "out", itemId: "EQ-1094", qty: 2, place: "Vallée de l'Ourika", note: "Pompage des caves" });
    expect(b.movements[0]).toMatchObject({ type: "out", itemId: "EQ-1094", qty: 2, delta: -2, stockAfter: before - 2, by: "resp.parc.u2", to: "Vallée de l'Ourika", note: "Pompage des caves" });
    expect(await stockOf("U2", "EQ-1094")).toBe(before - 2);
  });

  it("une sortie pour un incident sans destination prend son libellé", async () => {
    const b = await inscrire(await auth("admin"), { type: "out", itemId: "EQ-1058", qty: 1, incidentId: "INC-2616" });
    expect(b.movements[0].to).toMatch(/^INC-2616 · /);
    await inscrire(await auth("admin"), { type: "out", itemId: "EQ-1058", qty: 1, incidentId: "INC-0000" }, 404);
  });

  it("un transfert crée l'article dans le parc qui reçoit, puis le complète", async () => {
    const sender = (await stockOf("U2", "EQ-1027"))!;
    let b = await inscrire(await parc(), { type: "transfer", itemId: "EQ-1027", qty: 1, toUnitId: "U3" });
    const received = b.movements[0].toItemId!;
    expect(b.movements[0]).toMatchObject({ toUnitId: "U3", delta: -1 });
    expect((await items("U3")).find((i) => i.id === received)).toMatchObject({ desig: "Station de pompage mobile", stock: 1, unitId: "U3" });
    b = await inscrire(await parc(), { type: "transfer", itemId: "EQ-1027", qty: 2, toUnitId: "U3" });
    expect(b.movements[0].toItemId).toBe(received);
    expect(await stockOf("U3", received)).toBe(3);
    expect(await stockOf("U2", "EQ-1027")).toBe(sender - 3);
  });

  it("une correction ramène au stock compté, avec sa raison", async () => {
    const b = await inscrire(await parc(), { type: "adjust", itemId: "EQ-1044", counted: 1, note: "Deux kits partis en réparation" });
    expect(b.movements[0]).toMatchObject({ type: "adjust", cause: "count", stockAfter: 1 });
    expect(await stockOf("U2", "EQ-1044")).toBe(1);
    await inscrire(await parc(), { type: "adjust", itemId: "EQ-1044", counted: 1, note: "Même compte" }, 409);
    await inscrire(await parc(), { type: "adjust", itemId: "EQ-1044", counted: 0 }, 400);
  });

  it("refus : hors de son parc 403, stock insuffisant 409, inconnu 404, saisie invalide 400", async () => {
    const p = await parc();
    await inscrire(p, { type: "out", itemId: "EQ-1012", qty: 1, place: "Zone" }, 403);
    await inscrire(p, { type: "out", itemId: "EQ-1094", qty: 100_000, place: "Zone" }, 409);
    await inscrire(p, { type: "out", itemId: "EQ-9999", qty: 1, place: "Zone" }, 404);
    await inscrire(p, { type: "transfer", itemId: "EQ-1094", qty: 1, toUnitId: "U99" }, 404);
    await inscrire(p, { type: "transfer", itemId: "EQ-1094", qty: 1, toUnitId: "U2" }, 400);
    await inscrire(p, { type: "out", itemId: "EQ-1094", qty: 0, place: "Zone" }, 400);
    await inscrire(p, { type: "lost", itemId: "EQ-1094", qty: 1 }, 400);
    await inscrire(p, { type: "in", itemId: "EQ-1094", qty: 1 }, 400);
    await inscrire(p, { type: "in", itemId: "EQ-1094", qty: 1, place: "Base", stockAfter: 99 }, 400);
  });

  it("la gestion du parc s'inscrit aussi : article ajouté avec un stock, stock corrigé à la main", async () => {
    const p = await parc();
    const created = await base().post("/api/equipment-parks/U2/items").set(p).send({ desig: "Groupe de pompage", cat: "Hydraulique", stock: 5, threshold: 2, cond: "ok" }).expect(201);
    const eid = created.body.id as string;
    let b = await board(p);
    expect(b.movements[0]).toMatchObject({ type: "adjust", cause: "created", itemId: eid, delta: 5, stockAfter: 5, by: "resp.parc.u2" });
    await base().patch(`/api/equipment-parks/U2/items/${eid}`).set(p).send({ stock: 3 }).expect(200);
    b = await board(p);
    expect(b.movements[0]).toMatchObject({ type: "adjust", cause: "count", itemId: eid, delta: -2, stockAfter: 3 });
    // Un changement qui ne touche pas au stock n'est pas un mouvement.
    const total = b.total;
    await base().patch(`/api/equipment-parks/U2/items/${eid}`).set(p).send({ cond: "repair" }).expect(200);
    expect((await board(p)).total).toBe(total);
    await base().delete(`/api/equipment-parks/U2/items/${eid}`).set(await auth("admin")).expect(200);
    expect((await board(p)).movements[0]).toMatchObject({ cause: "removed", itemId: eid, delta: -3, stockAfter: 0 });
  });
});
