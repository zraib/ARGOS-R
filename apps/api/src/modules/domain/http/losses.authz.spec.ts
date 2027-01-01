// Qui valide l'identité d'un corps (réponses 71 et 72), et ce que les civils ne
// lisent pas des pertes militaires (réponse 70). Bout en bout, via HTTP.
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { DomainService } from "@/modules/domain/domain.service";
import { UsersService } from "@/modules/iam/users.service";

const SEISME = "INC-2616";
type Row = Record<string, unknown> & { id: string };

describe("Morgues et pertes militaires — droits via HTTP", () => {
  let app: INestApplication;
  let domain: DomainService;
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
    domain = app.get(DomainService);
    // Le mot de passe signe : ces comptes en ont un connu du test.
    jest.spyOn(app.get(UsersService), "verifyPassword").mockImplementation((_u, p) => p === "signe");
  });

  afterAll(async () => {
    await app.close();
  });

  it("le responsable de la morgue fixe valide et remet ; le chef du PC FAR complète le dossier, il ne le valide pas", async () => {
    const resp = await auth("resp_morgue", "j.bouzid");
    const far = await auth("far_chef", "t.mansouri");
    // La morgue d'Avicenne a son responsable : le PC FAR ne valide pas à sa place.
    app.get(UsersService).create("superadmin", "test", { matricule: "resp.m5", nom: "Tazi", roles: ["resp_morgue"], assignments: { morgue: "M5" } });
    const rec = domain.admitBody("M5", { foundAt: "Piste RP2010" }, "resp.m5");
    const url = "/api/morgues/M3/records/DVI-2";
    const signed = { status: "identified", lastName: "Amrani", firstName: "Salma", password: "signe" };
    await base().patch(`/api/morgues/M5/records/${rec.id}`).set(far).send({ samples: ["dna"], password: "signe" }).expect(200);
    await base().patch(`/api/morgues/M5/records/${rec.id}`).set(far).send({ status: "identified", lastName: "Amrani", idAuthority: "prosecutor", password: "signe" }).expect(403);
    // Sans l'autorité qui a signé : refusé par la règle, au responsable aussi.
    await base().patch(url).set(resp).send(signed).expect(409);
    const ok = (await base().patch(url).set(resp).send({ ...signed, idAuthority: "forensic_police", idAuthorityRef: "PV 88" }).expect(200)).body as Row;
    expect(ok).toMatchObject({ status: "identified", identifiedAs: "Amrani Salma", identifiedBy: "j.bouzid", idAuthority: "forensic_police", idAuthorityRef: "PV 88" });
    expect(ok.identifiedAt).toBeDefined();
    await base().patch(url).set(resp).send({ status: "released", releasedTo: "Famille Amrani", password: "signe" }).expect(200);
  });

  it("la morgue mobile prélève et transfère, mais ne valide pas ; chaque compte sait où il valide", async () => {
    const mobile = await auth("resp_mobile_morgue", "a.sefrioui");
    await base().patch("/api/morgues/MM1/records/DVI-6").set(mobile).send({ samples: ["dna", "fingerprint"], password: "signe" }).expect(200);
    await base().patch("/api/morgues/MM1/records/DVI-6").set(mobile).send({ status: "identified", lastName: "Naji", idAuthority: "prosecutor", password: "signe" }).expect(409);
    const valide = async (role: string, m: string, mid: string) => ((await base().get("/api/morgues").set(await auth(role, m)).expect(200)).body as (Row & { validates: boolean })[]).find((s) => s.id === mid)?.validates;
    expect(await valide("resp_morgue", "j.bouzid", "M3")).toBe(true);
    expect(await valide("pco_logistique", "k.filali", "M3")).toBe(false);
    expect(await valide("admin", "h.alami", "M3")).toBe(true);
    expect(await valide("far_chef", "t.mansouri", "M5")).toBe(false);
    // Sans responsable, ceux qui tiennent la fiche et lisent les noms valident : le dossier ne reste pas sans issue.
    expect(await valide("far_chef", "t.mansouri", "M2")).toBe(true);
    expect(await valide("far_logistique", "f.alaoui", "M2")).toBe(false);
    expect(await valide("coia", "a.berrami", "M2")).toBe(false);
  });

  it("les pertes militaires : comptées du côté militaire, absentes de tout ce que lit un civil", async () => {
    const pct = await auth("pct_chef", "m.kettani");
    const pco = await auth("pco_operations", "o.chraibi");
    const v = (await base().post(`/api/incidents/${SEISME}/victims`).set(pct).send({ kind: "dead", military: true, lastName: "Idrissi" }).expect(201)).body as Row;
    const fiche = async (qui: Record<string, string>) => ((await base().get("/api/incidents").set(qui).expect(200)).body as Row[]).find((i) => i.id === SEISME)!;
    // Quatre blessés militaires déclarés, six passés par le tri : le bilan lit le plus haut (ADR 0096).
    expect(await fiche(pct)).toMatchObject({ militaryLosses: { dead: 1, injured: 6, missing: 0 }, casualties: { dead: 34 } });
    expect((await fiche(pco)).militaryLosses).toBeUndefined();

    // Un civil ne compte pas les militaires, et ne trouve pas la fiche.
    await base().post(`/api/incidents/${SEISME}/victims`).set(pco).send({ kind: "dead", military: true }).expect(403);
    await base().patch(`/api/incidents/${SEISME}`).set(pco).send({ militaryLosses: { dead: 0, injured: 0, missing: 0 } }).expect(403);
    const lues = async (qui: Record<string, string>) => ((await base().get(`/api/incidents/${SEISME}/victims`).set(qui).expect(200)).body as Row[]).map((x) => x.id);
    expect(await lues(pct)).toContain(v.id);
    expect(await lues(pco)).not.toContain(v.id);
    await base().patch(`/api/incidents/${SEISME}/victims/${v.id}`).set(pco).send({ note: "x" }).expect(404);
    await base().post(`/api/incidents/${SEISME}/victims/${v.id}/morgue`).set(pco).send({ mid: "M3" }).expect(404);

    // Conduit dans une morgue civile : son responsable le reçoit, les autres civils ne lisent pas le dossier.
    await base().post(`/api/incidents/${SEISME}/victims/${v.id}/morgue`).set(pct).send({ mid: "M3" }).expect(201);
    const rid = domain.listVictims(SEISME).find((x) => x.id === v.id)!.recordId;
    const registre = async (role: string, m: string) => ((await base().get("/api/morgues/registry").set(await auth(role, m)).expect(200)).body as Row[]).map((r) => r.id);
    expect(await registre("resp_morgue", "j.bouzid")).toContain(rid);
    expect(await registre("far_operations", "b.haddad")).toContain(rid);
    expect(await registre("wali", "w.marrakech")).not.toContain(rid);
  });
});
