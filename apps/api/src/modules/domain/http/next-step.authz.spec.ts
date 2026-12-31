// ============================================================================
// IRIS — chaque pas prévient celui qui fait le suivant (ADR 0062), via HTTP
//
// Une fuite à Casablanca : le pays l'apprend, une unité y est affectée, une
// autre refuse, un abri et une morgue mobile s'y ouvrent, un moyen militaire
// est partagé. On lit la cloche de chacun, et surtout qui ne reçoit rien.
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";

const FUITE = "INC-2612";
const COIA = ["coia", "a.berrami"] as const;
const FAR = ["far_chef", "t.mansouri"] as const;
const U3 = ["resp_unit", "n.fassi"] as const;
const U7 = ["resp_unit", "essai.u7"] as const;
const PCO = ["pco_operations", "essai.pco"] as const;
type Who = readonly [string, string];

describe("Chaque pas prévient celui qui fait le suivant", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const as = async ([role, username]: Who) => ({ Authorization: `Bearer ${(await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string}` });
  const send = async (who: Who, path: string, body: object, status: number, verb: "post" | "patch" = "post") => {
    const res = await base()[verb](`/api${path}`).set(await as(who)).send(body);
    expect([path, res.status, res.status === status ? "" : res.body.message]).toEqual([path, status, ""]);
    return res.body;
  };
  const last = (matricule: string) => app.get(NoticesService).listFor(matricule)[0];
  const order = (unitId: string) => ({ incidentId: FUITE, label: "Confinement du quai", to: { role: "resp_unit", entity: unitId }, payload: { kind: "order", unitId } });
  let ordre = "";

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    const users = app.get(UsersService);
    users.create("superadmin", "test", { matricule: "essai.pco", nom: "Amine Tazi", roles: ["pco_operations"], assignments: { region: "Casablanca-Settat" } });
    users.create("superadmin", "test", { matricule: "essai.u7", nom: "Rachid Sekkat", roles: ["resp_unit"], assignments: { unit: "U7" } });
    await send(COIA, `/incidents/${FUITE}/command`, { far: { chef: "t.mansouri", logistique: "f.alaoui" }, tactical: { chef: "s.bennani", operations: "h.mernissi" } }, 200);
  }, 60_000);

  afterAll(() => app.close());

  it("un incident déclaré est appris par l'état-major et le Ministère de l'Intérieur, qui suivent le pays", async () => {
    const inc = await send(COIA, "/incidents", { type: "flood", titre: "Crue du Souss", region: "Souss-Massa", x: 0, y: 0, ll: [-9.4, 30.4], sev: "medium", st: "open" }, 201);
    for (const m of ["r.idrissi", "s.guerraoui"]) expect(last(m)).toMatchObject({ kind: "incident_declared", incidentId: inc.id });
  });

  it("un incident devenu critique alerte ceux qui peuvent le renforcer ; la gravité qui baisse se lit au fil, sans alerte", async () => {
    await send(FAR, `/incidents/${FUITE}`, { sev: "medium" }, 200, "patch");
    const avant = last("a.berrami")?.id;
    await send(FAR, `/incidents/${FUITE}`, { sev: "high" }, 200, "patch");
    for (const m of ["a.berrami", "r.idrissi", "s.guerraoui", "essai.pco", "s.bennani", "f.alaoui"]) expect(last(m)).toMatchObject({ kind: "command", step: "aggravated", incidentId: FUITE });
    expect(last("t.mansouri")).not.toMatchObject({ step: "aggravated" });
    // Enregistrer la fiche sans toucher à la gravité ne redit rien.
    const dit = last("a.berrami")?.id;
    await send(FAR, `/incidents/${FUITE}`, { sev: "high", desc: "Vanne fermée" }, 200, "patch");
    expect([dit === avant, last("a.berrami")?.id]).toEqual([false, dit]);
    const lignes = (await base().get("/api/feed").set(await as(COIA)).expect(200)).body as { txt: string }[];
    expect(lignes.filter((l) => l.txt.startsWith(`${FUITE} — Gravité passée`)).map((l) => l.txt.split("«")[1].split("»")[0].trim())).toEqual(expect.arrayContaining(["Critique", "Modérée"]));
  });

  it("une unité affectée : son responsable reçoit l'ordre, le PC tactique apprend qu'il la met en œuvre", async () => {
    ordre = (await send(COIA, "/missions", order("U3"), 201)).id;
    expect(last("n.fassi")).toMatchObject({ kind: "order", step: "received", unitId: "U3" });
    for (const m of ["s.bennani", "h.mernissi"]) expect(last(m)).toMatchObject({ kind: "order", step: "assigned", unitId: "U3" });
    // U3 est d'Agadir : la Place d'Armes de Casablanca n'a rien cédé.
    expect(last("p.casa")).not.toMatchObject({ step: "assigned" });
  });

  it("l'ordre accompli revient à celui qui l'a donné ; relevée, l'unité manque au PC tactique, qui le sait", async () => {
    await send(U3, `/missions/${ordre}/accept`, {}, 201);
    await send(U3, `/missions/${ordre}/complete`, {}, 201);
    expect(last("a.berrami")).toMatchObject({ kind: "order", step: "done", unitId: "U3" });
    const autre = (await send(COIA, "/missions", order("U5"), 201)).id;
    await send(COIA, `/missions/${autre}/cancel`, { reason: "Renfort inutile" }, 201);
    expect(last("h.mernissi")).toMatchObject({ kind: "order", step: "withdrawn", unitId: "U5", note: "Renfort inutile" });
  });

  it("une unité civile qui refuse le dit au PC opérationnel qui l'a affectée", async () => {
    const open = (await base().get(`/api/missions?incidentId=${FUITE}&openOnly=true`).set(await as(PCO)).expect(200)).body.missions as { id: string; to: { entity: string } }[];
    for (const m of open.filter((x) => x.to.entity === "U7")) await send(PCO, `/missions/${m.id}/cancel`, { reason: "Relève" }, 201);
    const id = (await send(PCO, "/missions", order("U7"), 201)).id;
    await send(U7, `/missions/${id}/decline`, { reason: "Déjà sur l'A7" }, 201);
    expect(last("essai.pco")).toMatchObject({ kind: "order", step: "declined", unitId: "U7", note: "Déjà sur l'A7" });
  });

  it("un abri rattaché s'annonce à son responsable, au terrain et aux civils ; détaché, aussi", async () => {
    await send(["admin", "h.alami"], "/shelters/AB-01", { incidentId: FUITE }, 200, "patch");
    expect(last("r.tahiri")).toMatchObject({ kind: "means", step: "opened", means: "shelter", meansId: "AB-01", incidentId: FUITE, about: ["AB-01"] });
    for (const m of ["s.bennani", "f.alaoui", "essai.pco"]) expect(last(m)).toMatchObject({ kind: "means", step: "opened", meansId: "AB-01" });
    // Une autre retouche de la fiche ne redit rien.
    const avant = last("f.alaoui")?.id;
    await send(["admin", "h.alami"], "/shelters/AB-01", { incidentId: FUITE, supplies: "low" }, 200, "patch");
    expect(last("f.alaoui")?.id).toBe(avant);
    await send(["admin", "h.alami"], "/shelters/AB-01", { incidentId: "" }, 200, "patch");
    expect(last("essai.pco")).toMatchObject({ kind: "means", step: "folded", meansId: "AB-01" });
  });

  it("une morgue mobile militaire reste entre militaires, jusqu'à ce que le PC FAR la partage, et le partage se reprend", async () => {
    const site = await send(FAR, "/morgues/mobile", { nom: "Morgue mobile du port", capacity: 20, site: "Port de Casablanca", ll: [-7.6, 33.6], incidentId: FUITE }, 201);
    expect(last("s.bennani")).toMatchObject({ kind: "means", step: "opened", means: "morgue", meansId: site.id, name: "Morgue mobile du port" });
    expect(last("essai.pco")).not.toMatchObject({ meansId: site.id });
    await send(FAR, `/incidents/${FUITE}/shares`, { kind: "morgue", id: site.id }, 201);
    for (const m of ["essai.pco", "w.casa"]) expect(last(m)).toMatchObject({ kind: "means", step: "shared", meansId: site.id, incidentId: FUITE });
    const bell = async () => (await base().get("/api/comms/notices").set(await as(PCO)).expect(200)).body as { meansId?: string }[];
    expect((await bell()).some((n) => n.meansId === site.id)).toBe(true);
    await base().delete(`/api/incidents/${FUITE}/shares/morgue/${site.id}`).set(await as(FAR)).expect(200);
    expect((await bell()).some((n) => n.meansId === site.id)).toBe(false);
  });
});
