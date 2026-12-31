// Les noms des blessés et des morts : qui les lit (réponse 54), et le
// déploiement d'une morgue mobile (réponse 53). Bout en bout, via HTTP.
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { UsersService } from "@/modules/iam/users.service";

const SEISME = "INC-2616";
type Row = Record<string, unknown> & { id: string; namesHidden?: true };

describe("Noms des blessés et des morts, morgue mobile — droits via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const auth = async (role: string, username: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) tokens.set(key, (await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string);
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    app.get(UsersService).create("superadmin", "test", { matricule: "dir.h4", nom: "Sabri", roles: ["resp_hospital"], assignments: { hospital: "H4" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("une victime nommée : lue avec son nom par ceux qui en ont le droit, sans par les autres, avec par l'hôpital qui la reçoit", async () => {
    const pct = await auth("pct_operations", "z.lahlou");
    const soutien = await auth("pct_logistique", "y.sabri");
    const v = (await base().post(`/api/incidents/${SEISME}/victims`).set(pct).send({ kind: "injured", lastName: "Aït Ali", firstName: "Hamid", age: 41, note: "Frère de Saïd", hospitalId: "H4" }).expect(201)).body as Row;
    const lue = async (qui: Record<string, string>) => ((await base().get(`/api/incidents/${SEISME}/victims`).set(qui).expect(200)).body as Row[]).find((x) => x.id === v.id)!;

    for (const [role, m] of [["coia", "a.berrami"], ["far_chef", "t.mansouri"], ["far_operations", "b.haddad"], ["wali", "w.marrakech"], ["pco_operations", "o.chraibi"], ["resp_hospital", "dir.h4"]]) {
      expect([role, (await lue(await auth(role, m))).lastName]).toEqual([role, "Aït Ali"]);
    }
    for (const [role, m] of [["pct_logistique", "y.sabri"], ["pct_securite", "h.amrani"], ["far_planification", "d.rami"], ["pco_logistique", "k.filali"], ["pco_communication", "i.ouazzani"]]) {
      const x = await lue(await auth(role, m));
      expect([role, x]).toEqual([role, expect.objectContaining({ id: v.id, kind: "injured", age: 41, namesHidden: true })]);
      for (const champ of ["lastName", "firstName", "cni", "note"]) expect([role, champ in x]).toEqual([role, false]);
    }
    // Sans lire le nom, on ne corrige pas la fiche : on l'effacerait sans le savoir.
    await base().patch(`/api/incidents/${SEISME}/victims/${v.id}`).set(soutien).send({ lastName: "" }).expect(403);
    await base().delete(`/api/incidents/${SEISME}/victims/${v.id}`).set(soutien).expect(403);
    // Mais ce qu'on a saisi, on le relit.
    const sienne = (await base().post(`/api/incidents/${SEISME}/victims`).set(soutien).send({ kind: "injured", lastName: "Oufkir" }).expect(201)).body as Row;
    expect(((await base().get(`/api/incidents/${SEISME}/victims`).set(soutien).expect(200)).body as Row[]).find((x) => x.id === sienne.id)).toMatchObject({ lastName: "Oufkir" });
  });

  it("le registre mortuaire : les dossiers viennent sans nom, historique et remise compris", async () => {
    const admin = (await base().get("/api/morgues/registry").set(await auth("admin", "h.alami")).expect(200)).body as Row[];
    const nommes = admin.filter((r) => r.identifiedAs);
    expect(nommes.length).toBeGreaterThan(0);
    const tus = (await base().get("/api/morgues/registry").set(await auth("far_logistique", "f.alaoui")).expect(200)).body as Row[];
    expect(tus.map((r) => r.id)).toEqual(admin.map((r) => r.id));
    expect(tus.every((r) => r.namesHidden)).toBe(true);
    const texte = JSON.stringify(tus);
    for (const r of nommes) expect([r.id, texte.includes(String(r.identifiedAs))]).toEqual([r.id, false]);
    // Le responsable d'une morgue lit les noms de la sienne, et d'elle seule.
    const m3 = (await base().get("/api/morgues/registry").set(await auth("resp_morgue", "j.bouzid")).expect(200)).body as (Row & { mid: string })[];
    expect(m3.some((r) => r.mid === "M3")).toBe(true);
    for (const r of m3) expect([r.id, r.mid === "M3", !r.namesHidden]).toEqual([r.id, r.mid === "M3", r.mid === "M3"]);
  });

  it("déployer une morgue mobile : PC FAR, logistique du PC opérationnel, directeur d'hôpital ; chacun du sien, repliée par eux", async () => {
    const corps = { nom: "Morgue mobile d'essai", capacity: 20, site: "Imlil", ll: [-7.92, 31.14] };
    for (const [role, m] of [["coia", "a.berrami"], ["pct_logistique", "y.sabri"], ["pct_chef", "m.kettani"], ["pco_operations", "o.chraibi"], ["resp_morgue", "j.bouzid"], ["resp_mobile_morgue", "a.sefrioui"]]) {
      expect([role, (await base().post("/api/morgues/mobile").set(await auth(role, m)).send(corps)).status]).toEqual([role, 403]);
    }
    const far = await auth("far_logistique", "f.alaoui");
    const pco = await auth("pco_logistique", "k.filali");
    const dir = await auth("resp_hospital", "dir.h4");
    const militaire = (await base().post("/api/morgues/mobile").set(far).send(corps).expect(201)).body as Row;
    expect(militaire).toMatchObject({ kind: "mobile", side: "military" });
    await base().post("/api/morgues/mobile").set(pco).send({ ...corps, side: "military" }).expect(403);
    const civile = (await base().post("/api/morgues/mobile").set(pco).send(corps).expect(201)).body as Row;
    expect(civile).toMatchObject({ side: "civil" });
    const sienne = (await base().post("/api/morgues/mobile").set(dir).send(corps).expect(201)).body as Row;
    expect(sienne).toMatchObject({ side: "military", hospitalId: "H4" });

    await base().post(`/api/morgues/${militaire.id}/recall`).set(pco).send({}).expect(404);
    await base().post(`/api/morgues/${militaire.id}/recall`).set(dir).send({}).expect(403);
    await base().post(`/api/morgues/${civile.id}/recall`).set(far).send({}).expect(403);
    await base().post(`/api/morgues/${civile.id}/recall`).set(await auth("pct_logistique", "y.sabri")).send({}).expect(403);
    for (const [qui, id] of [[far, militaire.id], [pco, civile.id], [dir, sienne.id]] as const) await base().post(`/api/morgues/${id}/recall`).set(qui).send({}).expect(201);
  });

  it("chaque côté tient ses fiches : la logistique du PC FAR les militaires, celle du PC opérationnel les civiles", async () => {
    const far = await auth("far_logistique", "f.alaoui");
    const pco = await auth("pco_logistique", "k.filali");
    await base().patch("/api/hospitals/H4").set(far).send({ amb: 9 }).expect(200);
    await base().patch("/api/hospitals/HC072").set(far).send({ amb: 9 }).expect(403);
    await base().patch("/api/hospitals/HC072").set(pco).send({ amb: 9 }).expect(200);
    await base().patch("/api/hospitals/H4").set(pco).send({ amb: 9 }).expect((r) => expect([403, 404]).toContain(r.status));
    await base().patch("/api/shelters/AB-01").set(far).send({ occupants: 320 }).expect(403);
    await base().patch("/api/shelters/AB-06").set(far).send({ occupants: 320 }).expect(200);
    // Les listes nominatives et les parcs suivent la même règle, et l'écran le sait avant d'essayer.
    const liste = async (hid: string) => (await base().get(`/api/hospitals/${hid}/members`).set(far).expect(200)).body as { canAdd: boolean; canEdit: boolean };
    expect(await liste("H4")).toMatchObject({ canEdit: true });
    expect(await liste("HC072")).toMatchObject({ canAdd: false, canEdit: false });
    await base().post("/api/equipment-parks/U14/items").set(far).send({ desig: "Groupe électrogène", cat: "Énergie", stock: 1, threshold: 0, cond: "ok" }).expect(403);
    await base().post("/api/equipment-parks/U14/items").set(pco).send({ desig: "Groupe électrogène", cat: "Énergie", stock: 1, threshold: 0, cond: "ok" }).expect(201);
  });

  it("ouvrir un site : du côté de qui l'ouvre, jamais par un responsable, et le côté ne change que par l'Administration", async () => {
    const abri = { nom: "Gymnase Al Massira", ville: "Marrakech", kind: "dur", building: "autre", capacity: 80 };
    const far = await auth("far_logistique", "f.alaoui");
    const pco = await auth("pco_logistique", "k.filali");
    const militaire = (await base().post("/api/shelters").set(far).send(abri).expect(201)).body as Row;
    const civil = (await base().post("/api/shelters").set(pco).send({ ...abri, nom: "Salle Al Amal" }).expect(201)).body as Row;
    expect([militaire.side, civil.side]).toEqual(["military", "civil"]);
    await base().post("/api/shelters").set(far).send({ ...abri, side: "civil" }).expect(403);
    await base().post("/api/shelters").set(pco).send({ ...abri, side: "military" }).expect(403);
    await base().post("/api/shelters").set(await auth("resp_shelter", "r.tahiri")).send(abri).expect(403);
    await base().post("/api/hospitals").set(await auth("resp_hospital", "dir.h4")).send({ nom: "Clinique", ville: "Rabat", kind: "mil", lits: 20, rea: 2, staff: 30, amb: 1, heli: 0, x: 40, y: 40, ll: [-6.8, 34] }).expect(403);
    await base().patch(`/api/shelters/${militaire.id}`).set(far).send({ side: "civil" }).expect(403);
    await base().patch(`/api/shelters/${militaire.id}`).set(await auth("admin", "h.alami")).send({ side: "civil" }).expect(200);
  });
});
