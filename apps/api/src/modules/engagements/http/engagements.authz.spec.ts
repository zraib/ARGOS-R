// ============================================================================
// IRIS — engagements et recherches du personnel et des moyens via HTTP : qui
// lit, qui engage, sur quel incident, et ce que deviennent les fiches et le
// stock
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

interface Engagement {
  id: string;
  kind: string;
  resourceId: string;
  incidentId: string;
  incidentLabel: string;
  status: string;
  qty: number;
  mission: string;
  relief: boolean;
}
interface Board {
  open: Engagement[];
  released: Engagement[];
  last: string[];
  canAssign: boolean;
  canRelease: boolean;
  incidents: { id: string }[];
}
interface Person {
  id: string;
  nom: string;
  holderKind: string;
  holderId: string;
  status: string;
  engagement: { engagementId: string; incidentId: string; incidentLabel: string } | null;
}
interface People {
  people: Person[];
  open: Engagement[];
  restricted: boolean;
  canAssign: boolean;
}
interface Means {
  vehicles: { id: string; plate: string; status: string; holderId: string; engagement: unknown }[];
  stock: { id: string; desig: string; unitId: string; stock: number; engaged: number }[];
}

describe("Engagements et recherches — droits, portée et gestes via HTTP", () => {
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
  const SEISME = "INC-2616";
  const CRUES = "INC-2617";
  /** Feu de Chefchaouen : hors de portée du PC FAR du séisme, qui conduit aussi les crues. */
  const AILLEURS = "INC-2618";
  // Affecter revient au COIA et au PC FAR : la Cellule opérations `b.haddad`
  // (seed) tient le séisme, une Cellule logistique est déployée sur les crues.
  // Le PC tactique (`y.tazi`) lit, et met en œuvre ce qu'on lui a affecté.
  const conduite = () => auth("far_operations", "b.haddad");
  const soutien = () => auth("far_logistique", "cv.engagements");
  const tactique = () => auth("pct_operations", "y.tazi");
  const people = async (who: Record<string, string>, status = 200) => (await base().get("/api/directory/people").set(who).expect(status)).body as People;
  const board = async (who: Record<string, string>) => (await base().get("/api/engagements").set(who).expect(200)).body as Board;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    const users = app.get(UsersService);
    users.create("superadmin", "test", { matricule: "cv.engagements", nom: "Alaoui", roles: ["far_logistique"] });
    users.create("superadmin", "test", { matricule: "ru.u3", nom: "Kettani", roles: ["resp_unit"], assignments: { unit: "U3" } });
    const sa = await auth("superadmin", "m.zraib");
    await base().post(`/api/incidents/${SEISME}/deployments`).set(sa).send({ matricule: "y.tazi" }).expect(201);
    await base().post(`/api/incidents/${CRUES}/deployments`).set(sa).send({ matricule: "cv.engagements" }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session : 401 ; chaque route demande son droit", async () => {
    for (const path of ["/api/directory/people", "/api/directory/means", "/api/engagements"]) await base().get(path).expect(401);
    await base().post("/api/engagements").send({}).expect(401);
    for (const role of ["admin", "coia", "far_chef", "far_operations", "pct_chef", "pct_operations", "pct_logistique", "resp_unit"]) await people(await auth(role));
    for (const role of ["strategic", "place_arme", "interieur", "pco_logistique", "pct_securite", "resp_hospital", "resp_equipment", "pco_communication"]) await people(await auth(role), 403);
    for (const role of ["admin", "coia", "far_operations", "pct_logistique", "resp_unit", "resp_equipment", "place_arme"]) await base().get("/api/directory/means").set(await auth(role)).expect(200);
    for (const role of ["strategic", "interieur", "pco_secretariat", "resp_hospital", "resp_shelter"]) await base().get("/api/directory/means").set(await auth(role)).expect(403);
    for (const role of ["interieur", "pco_technique", "pco_communication", "resp_unit"]) await base().get("/api/engagements").set(await auth(role)).expect(403);
  });

  it("la recherche du personnel couvre toute la station ; la démonstration est engagée au séisme", async () => {
    const all = await people(await auth("admin"));
    expect(new Set(all.people.map((p) => p.holderKind))).toEqual(new Set(["unit", "hospital", "field_hospital", "shelter", "morgue"]));
    expect(all.restricted).toBe(false);
    const engaged = all.people.filter((p) => p.engagement);
    expect(engaged.length).toBeGreaterThan(0);
    expect(engaged.every((p) => p.engagement!.incidentId === SEISME && p.status === "deployed")).toBe(true);
    expect(all.open.length).toBe(engaged.length);
    // Le Responsable Unité ne lit que son unité, et pas la fiche d'une autre.
    const mine = await people(await auth("resp_unit", "ru.u3"));
    expect(mine.restricted).toBe(true);
    expect(mine.people.length).toBeGreaterThan(0);
    expect(mine.people.every((p) => p.holderKind === "unit" && p.holderId === "U3")).toBe(true);
    const other = all.people.find((p) => p.holderId !== "U3")!;
    await base().get(`/api/directory/people/${other.id}`).set(await auth("resp_unit", "ru.u3")).expect(404);
    await base().get(`/api/directory/people/${other.id}`).set(await auth("admin")).expect(200);
  });

  it("un compte qui ne voit pas le séisme sait qu'une personne est prise, pas où", async () => {
    const outsider = await people(await soutien());
    const p = outsider.people.find((x) => x.engagement)!;
    expect(p.engagement).toMatchObject({ incidentId: "", incidentLabel: "Une autre opération" });
    expect((await board(await soutien())).open.every((e) => e.incidentId !== SEISME)).toBe(true);
  });

  it("engager : sur un incident visible et ouvert, tout le lot ou rien, le stock sort du parc", async () => {
    const b = await conduite();
    const dir = await people(b);
    expect(dir).toMatchObject({ canAssign: true });
    // Le PC FAR engage les militaires : U2 à U6 sont des FAR.
    const military = (p: { holderId: string }) => /^U[2-6]$/.test(p.holderId);
    const free = dir.people.filter((p) => p.status === "available" && !p.engagement && military(p)).slice(0, 2);
    const means = (await base().get("/api/directory/means").set(b).expect(200)).body as Means;
    const truck = means.vehicles.find((v) => v.status === "available" && !v.engagement && military(v))!;
    const item = means.stock.find((s) => s.stock >= 5 && military({ holderId: s.unitId }))!;

    // Hors de portée : inconnu. Inconnu : 404. Lot invalide : 400.
    await base().post("/api/engagements").set(b).send({ incidentId: AILLEURS, items: [{ kind: "person", id: free[0].id }] }).expect(404);
    await base().post("/api/engagements").set(b).send({ incidentId: "INC-0000", items: [{ kind: "person", id: free[0].id }] }).expect(404);
    await base().post("/api/engagements").set(b).send({ incidentId: SEISME, items: [] }).expect(400);
    await base().post("/api/engagements").set(b).send({ incidentId: SEISME, items: [{ kind: "drone", id: "X" }] }).expect(400);
    // L'administration et le PC tactique lisent, n'affectent pas.
    for (const lecteur of [await auth("admin"), await tactique()]) {
      expect(await board(lecteur)).toMatchObject({ canAssign: false, canRelease: false });
      await base().post("/api/engagements").set(lecteur).send({ incidentId: SEISME, items: [{ kind: "person", id: free[0].id }] }).expect(403);
    }
    // Une personne déjà engagée fait tomber le lot.
    const busy = dir.people.find((p) => p.engagement && military(p))!;
    await base().post("/api/engagements").set(b).send({ incidentId: SEISME, items: [{ kind: "person", id: free[0].id }, { kind: "person", id: busy.id }] }).expect(409);
    expect((await people(b)).people.find((p) => p.id === free[0].id)?.engagement).toBeNull();

    const res = await base()
      .post("/api/engagements")
      .set(b)
      .send({ incidentId: SEISME, mission: "Déblaiement Amizmiz", items: [...free.map((p) => ({ kind: "person", id: p.id })), { kind: "vehicle", id: truck.id }, { kind: "stock", id: item.id, qty: 5 }] })
      .expect(201);
    const after = res.body as Board;
    expect(after.last).toHaveLength(4);
    const mine = after.open.filter((e) => after.last.includes(e.id));
    expect(mine.map((e) => e.kind)).toEqual(["person", "person", "vehicle", "stock"]);
    expect(mine.every((e) => e.mission === "Déblaiement Amizmiz" && e.incidentId === SEISME)).toBe(true);
    const stockAfter = ((await base().get("/api/directory/means").set(b).expect(200)).body as Means).stock.find((s) => s.id === item.id)!;
    expect(stockAfter).toMatchObject({ stock: item.stock - 5, engaged: item.engaged + 5 });
    // La sortie est au journal des mouvements du parc.
    const journal = (await base().get("/api/inventory/movements").set(await auth("admin")).expect(200)).body as { movements: { type: string; itemId: string; qty: number; incidentId: string | null; note: string }[] };
    expect(journal.movements[0]).toMatchObject({ type: "out", itemId: item.id, qty: 5, incidentId: SEISME });
    expect(journal.movements[0].note).toContain(mine[3].id);

    // Libérer : repos pour l'une, matériel en partie rentré.
    const released = (
      await base()
        .post("/api/engagements/release")
        .set(b)
        .send({ items: [{ id: mine[0].id, back: "rest" }, { id: mine[1].id }, { id: mine[2].id, back: "maintenance" }, { id: mine[3].id, returned: 3 }], note: "Relève" })
        .expect(200)
    ).body as Board;
    expect(released.open.some((e) => after.last.includes(e.id))).toBe(false);
    expect((await people(b)).people.find((p) => p.id === free[0].id)).toMatchObject({ status: "rest", engagement: null });
    const restocked = ((await base().get("/api/directory/means").set(b).expect(200)).body as Means).stock.find((s) => s.id === item.id)!;
    expect(restocked.stock).toBe(item.stock - 2);
    await base().post("/api/engagements/release").set(b).send({ items: [{ id: mine[0].id }] }).expect(409);
  });

  it("la Cellule logistique du PC FAR affecte sur son opération ; la fiche d'une personne montre ses engagements", async () => {
    const v = await soutien();
    const dir = await people(v);
    const doc = dir.people.find((p) => p.holderKind === "hospital" && p.status === "available" && !p.engagement)!;
    const res = (await base().post("/api/engagements").set(v).send({ incidentId: CRUES, mission: "Poste médical avancé", items: [{ kind: "person", id: doc.id }] }).expect(201)).body as Board;
    const e = res.open.find((x) => res.last.includes(x.id))!;
    const profile = (await base().get(`/api/directory/people/${doc.id}`).set(v).expect(200)).body as { person: Person & { history: { kind: string }[] }; engagements: Engagement[] };
    expect(profile.person.engagement).toMatchObject({ engagementId: e.id, incidentId: CRUES });
    expect(profile.person.history.at(-1)).toMatchObject({ kind: "engaged" });
    expect(profile.engagements[0]).toMatchObject({ id: e.id, status: "open" });
    // Une fiche engagée ne se retire pas et ne change pas de disponibilité à la main.
    await base().patch(`/api/hospitals/${(profile.person as Person).holderId}/members/${doc.id}`).set(await auth("superadmin")).send({ status: "rest" }).expect(409);
    await base().delete(`/api/hospitals/${(profile.person as Person).holderId}/members/${doc.id}`).set(await auth("superadmin")).expect(409);
  });

  it("supprimer un incident clôt d'office ses engagements", async () => {
    const sa = await auth("superadmin", "m.zraib");
    const created = (await base().post("/api/incidents").set(sa).send({ titre: "Essai — effondrement", type: "industrial", region: "Souss-Massa", sev: "low", st: "open", x: 40, y: 40, ll: [-9.6, 30.42] }).expect(201)).body as { id: string };
    const dir = await people(sa);
    const free = dir.people.find((p) => p.status === "available" && !p.engagement)!;
    await base().post("/api/engagements").set(sa).send({ incidentId: created.id, items: [{ kind: "person", id: free.id }] }).expect(201);
    expect((await people(sa)).people.find((p) => p.id === free.id)?.engagement).toMatchObject({ incidentId: created.id });
    await base().delete(`/api/incidents/${created.id}`).set(sa).expect(200);
    expect((await people(sa)).people.find((p) => p.id === free.id)).toMatchObject({ status: "available", engagement: null });
  });
});
