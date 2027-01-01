// ============================================================================
// IRIS — familles d'un abri et recherche d'un proche via HTTP : qui lit les
// noms, qui inscrit, et comment le nombre d'hébergés suit
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { HouseholdsView } from "@/modules/families/application/households.service";
import { RelativesService, type RelativesBoardView } from "@/modules/families/application/relatives.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { ROLES, roleHasPermission } from "@/shared/permissions";

const SEISME = "INC-2616";

describe("Familles et proches — droits et gestes via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const WHO: Record<string, string> = { resp_shelter: "r.tahiri", pct_operations: "z.lahlou", pct_chef: "m.kettani", pco_logistique: "k.filali", pco_technique: "l.berrada", far_operations: "b.haddad", resp_morgue: "j.bouzid" };
  const auth = async (role: string, username = WHO[role] ?? `t-${role}`) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  const register = async (id: string, role = "resp_shelter") => (await base().get(`/api/shelters/${id}/families`).set(await auth(role)).expect(200)).body as HouseholdsView;
  const board = async (role = "pct_operations") => (await base().get("/api/relatives").set(await auth(role)).expect(200)).body as RelativesBoardView;
  const arrive = async (id: string, body: object, status = 201, role = "resp_shelter") => (await base().post(`/api/shelters/${id}/families`).set(await auth(role)).send(body).expect(status)).body;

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

  it("les noms sont à ceux qui tiennent l'abri et à ceux qui lisent les noms", async () => {
    const mine = await register("AB-01");
    expect(mine.canKeep).toBe(true);
    expect(mine.families.find((f) => f.id === "FA-0002")).toMatchObject({ head: "Khadija Bourhim", note: expect.any(String) });
    expect((await register("AB-01", "far_operations")).families[0].head).toBeDefined();
    const technique = await register("AB-01", "pco_technique");
    expect(technique.canKeep).toBe(false);
    expect(technique.families).toHaveLength(mine.families.length);
    for (const f of [...technique.families, ...technique.announced]) {
      expect(f.namesHidden).toBe(true);
      expect([f.head, f.note]).toEqual([undefined, undefined]);
      expect(f.people).toBeGreaterThan(0);
    }
    // Un abri militaire n'existe pas pour un civil.
    await base().get("/api/shelters/AB-06/families").set(await auth("pco_technique")).expect(404);
    await base().get("/api/shelters/AB-99/families").set(await auth("pct_operations")).expect(404);
  });

  it("le responsable inscrit dans le sien seulement ; un lecteur n'inscrit pas", async () => {
    const family = { head: "Test Interdit", people: 2 };
    await arrive("AB-02", family, 403);
    await arrive("AB-01", family, 403, "pco_technique");
    await arrive("AB-06", family, 404, "pco_logistique");
  });

  it("le nombre d'hébergés suit : arrivée, famille déjà comptée, correction, départ", async () => {
    const before = await register("AB-01");
    const after: HouseholdsView = await arrive("AB-01", { head: "Driss Essai", people: 5, needs: ["infant"] });
    expect(after.occupants).toBe(before.occupants + 5);
    expect(after.registered).toBe(before.registered + 5);
    const id = after.families.find((f) => f.head === "Driss Essai")!.id;

    const counted: HouseholdsView = await arrive("AB-01", { head: "Halima Essai", people: 3, alreadyCounted: true });
    expect(counted.occupants).toBe(after.occupants);

    const fixed = await base().patch(`/api/shelters/AB-01/families/${id}`).set(await auth("resp_shelter")).send({ people: 6 }).expect(200);
    expect(fixed.body.occupants).toBe(after.occupants + 1);
    const gone = await base().post(`/api/shelters/AB-01/families/${id}/departure`).set(await auth("resp_shelter")).send({ to: "relatives", place: "Marrakech" }).expect(200);
    expect(gone.body.occupants).toBe(before.occupants);
    expect(gone.body.families.at(-1).left ?? gone.body.families.find((f: { id: string }) => f.id === id).left).toBeDefined();
    // Déjà partie.
    await base().post(`/api/shelters/AB-01/families/${id}/departure`).set(await auth("resp_shelter")).send({ to: "home" }).expect(409);
  });

  it("un abri plein n'inscrit plus d'arrivée, et la fiche ne descend pas sous les inscrits", async () => {
    const { capacity, occupants, registered } = await register("AB-01");
    const patch = async (body: object) => (await base().patch("/api/shelters/AB-01").set(await auth("resp_shelter")).send(body)).status;
    expect(await patch({ occupants: capacity - 1 })).toBe(200);
    expect((await arrive("AB-01", { head: "Une De Trop", people: 2 }, 409)).message).toContain("1 place");
    expect(await patch({ occupants: registered - 1 })).toBe(409);
    expect(await patch({ occupants })).toBe(200);
  });

  it("une famille envoyée vers un autre abri y est attendue, puis reçue", async () => {
    const waiting = (await register("AB-01")).announced;
    expect(waiting).toMatchObject([{ head: "Abdellah Ouakrim", people: 4, from: "École Talat N'Yaaqoub" }]);
    const before = await register("AB-01");
    const got: HouseholdsView = await arrive("AB-01", { head: "Abdellah Ouakrim", people: 4, needs: ["reduced_mobility"], fromId: waiting[0].id });
    expect(got.announced).toEqual([]);
    expect(got.occupants).toBe(before.occupants + 4);
    await arrive("AB-01", { head: "Abdellah Ouakrim", people: 4, fromId: waiting[0].id }, 409);
  });

  it("le terrain envoie des familles à un abri : il est prévenu, les places sont retenues, l'inscription fait baisser l'annonce", async () => {
    const send = async (who: string, body: object, status = 201) => (await base().post("/api/arrivals").set(await auth(who)).send(body).expect(status)).body;
    const { capacity, occupants } = await register("AB-01");
    const free = capacity - occupants;
    const body = { shelterId: "AB-01", incidentId: SEISME, damageId: "EV-8801", from: "Maisons en pisé · Douar Tnirt", people: free };
    await send("pct_securite", body, 403);
    await send("pct_operations", { ...body, people: free + 1 }, 409);
    await send("pct_operations", { ...body, shelterId: "AB-99" }, 404);
    const sent = (await send("pct_operations", body)).arrivals.find((a: { people: number; damageId?: string }) => a.damageId === "EV-8801");
    expect(sent).toMatchObject({ awaited: free, received: 0, mayClose: true });
    expect(app.get(NoticesService).listFor("r.tahiri").filter((n) => n.kind === "arrival")).toHaveLength(1);
    // Ces places sont promises : elles ne se promettent pas deux fois.
    expect((await send("far_operations", { ...body, people: 1 }, 409)).message).toContain("plus de place");

    const came: HouseholdsView = await arrive("AB-01", { head: "Aïcha Tnirt", people: 2, arrivalId: sent.id });
    expect(came.expected.find((x) => x.id === sent.id)).toMatchObject({ awaited: free - 2 });
    expect(came.occupants).toBe(occupants + 2);
    // Les autres ne viennent plus : l'abri le dit, et le terrain le lit.
    await base().post(`/api/arrivals/${sent.id}/close`).set(await auth("resp_hospital")).expect(403);
    await base().post(`/api/arrivals/${sent.id}/close`).set(await auth("resp_shelter")).expect(200);
    expect((await register("AB-01")).expected).toEqual([]);
    await arrive("AB-01", { head: "Un De Plus", people: 1, arrivalId: sent.id }, 409);
    const read = (await base().get("/api/arrivals").set(await auth("pct_operations")).expect(200)).body.arrivals.find((a: { id: string }) => a.id === sent.id);
    expect(read).toMatchObject({ received: 2, awaited: 0, mayClose: false });
  });

  it("recherche d'un proche : l'équipe des Actions sociales la tient, son chef et l'Administrateur lisent", async () => {
    for (const role of ROLES.filter((r) => r !== "superadmin")) {
      const reads = roleHasPermission(role, "relatives:view");
      expect([role, reads]).toEqual([role, ["admin", "pct_chef", "pct_operations"].includes(role)]);
      // Qui cherche un proche lit les noms des blessés et des morts.
      if (reads) expect([role, roleHasPermission(role, "identities:view")]).toEqual([role, true]);
    }
    for (const role of ["resp_shelter", "far_operations", "pco_logistique"]) await base().get("/api/relatives").set(await auth(role)).expect(403);
    expect(await board("pct_chef")).toMatchObject({ canKeep: false, opensFor: [] });
    expect(await board()).toMatchObject({ canKeep: true, opensFor: [SEISME] });
    await base().post("/api/relatives/search").set(await auth("pct_chef")).send({ lastName: "Amghar" }).expect(403);
  });

  it("propose les pistes de tous les registres, et suit la personne reconnue jusqu'à l'appel", async () => {
    const found = (await base().post("/api/relatives/search").set(await auth("pct_operations")).send({ lastName: "Ait Oussaid", firstName: "Brahim" }).expect(200)).body;
    expect(found).toMatchObject([{ source: "morgue", state: "dead", signed: true, closeness: "exact" }]);

    const asked = await base()
      .post("/api/relatives").set(await auth("pct_operations"))
      .send({ incidentId: SEISME, caller: { name: "Nadia Bourhim", phone: "0661000009" }, sought: { lastName: "Bourhim", firstName: "Khadija" } })
      .expect(201);
    const id = asked.body.requests[0].id as string;
    expect(asked.body.requests[0]).toMatchObject({ stage: "searching", hits: [{ key: "family:FA-0002", state: "sheltered", place: { id: "AB-01" } }] });
    const act = async (path: string, body: object, status = 200) => (await base().post(`/api/relatives/${id}/${path}`).set(await auth("pct_operations")).send(body).expect(status)).body as RelativesBoardView;
    const mine = (b: RelativesBoardView) => b.requests.find((r) => r.id === id)!;

    await act("call", { result: "reached" }, 409);
    expect(mine(await act("verdict", { key: "family:FA-0002", same: true }))).toMatchObject({ stage: "located", match: { conclusive: true } });
    // La famille quitte l'abri entre-temps : l'opérateur lit où elle est maintenant.
    await base().post("/api/shelters/AB-01/families/FA-0002/departure").set(await auth("resp_shelter")).send({ to: "hospital", place: "Hôpital Mohammed VI" }).expect(200);
    expect(mine(await board()).match?.trace).toMatchObject({ state: "left", place: { id: "AB-01" }, to: { kind: "hospital", name: "Hôpital Mohammed VI" } });
    expect(mine(await act("call", { result: "reached" }))).toMatchObject({ stage: "closed", closed: { how: "informed" }, hits: [] });
    expect(mine(await act("reopen", {})).stage).toBe("located");
    await act("close", { how: "found_by_family" });
  });

  it("une nouvelle fiche qui ressemble alerte l'équipe", async () => {
    await base()
      .post("/api/relatives").set(await auth("pct_operations"))
      .send({ incidentId: SEISME, caller: { name: "Omar Zemmouri", phone: "0661000010" }, sought: { lastName: "Zemmouri", firstName: "Salma", sex: "f", age: 30 } })
      .expect(201);
    app.get(RelativesService).review();
    const heard = () => app.get(NoticesService).listFor("z.lahlou").filter((n) => n.kind === "relative" && n.sought === "Salma Zemmouri");
    expect(heard()).toEqual([]);
    await base().post(`/api/incidents/${SEISME}/victims`).set(await auth("pct_operations")).send({ kind: "injured", lastName: "Zemouri", firstName: "Salma", sex: "f", hospitalId: "H2" }).expect(201);
    expect(app.get(RelativesService).review()).toBe(1);
    expect(app.get(RelativesService).review()).toBe(0);
    expect(heard()).toMatchObject([{ step: "hit", state: "injured", incidentId: SEISME }]);
    const mine = (await board()).requests.find((r) => r.sought.firstName === "Salma")!;
    expect(mine.hits).toMatchObject([{ source: "hospital", newSince: expect.any(String) }]);
  });
});
