import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { PRESENCE_WINDOW_MS, UsersService } from "@/modules/iam/users.service";

// ============================================================================
// Présence des comptes — « en ligne » dans la gestion des utilisateurs.
//
// Un compte est en ligne s'il a ouvert une session, ne l'a pas fermée, n'est
// pas suspendu, et si l'API a servi une requête pour lui dans les dernières
// minutes. Ces tests verrouillent les quatre sorties : la déconnexion, la
// suspension, la suppression, et le silence d'un navigateur fermé.
// ============================================================================

describe("Présence — connexion, déconnexion, suspension, suppression", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const token = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  type User = { id: string; matricule: string; online: boolean; status: string };
  const registre = async (): Promise<User[]> =>
    (await base().get("/api/iam/users").set(auth(await token("su.test", "superadmin"))).expect(200)).body as User[];
  const compte = async (matricule: string) => (await registre()).find((u) => u.matricule === matricule);
  const connecter = async (matricule: string, password: string): Promise<string> =>
    (await base().post("/api/auth/login").send({ matricule, password }).expect(201)).body.access_token as string;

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

  it("au démarrage, personne n'est en ligne : aucune session n'a été ouverte", async () => {
    expect((await registre()).filter((u) => u.online)).toEqual([]);
  });

  it("la déconnexion exige une session (401 sans jeton)", async () => {
    await base().post("/api/auth/logout").expect(401);
  });

  it("se connecter met le compte en ligne, se déconnecter l'en retire", async () => {
    const t = await connecter("y.tazi", "argos");
    expect((await compte("y.tazi"))?.online).toBe(true);

    const res = await base().post("/api/auth/logout").set(auth(t)).expect(200);
    expect(res.body).toEqual({ ok: true });
    expect((await compte("y.tazi"))?.online).toBe(false);
  });

  it("la déconnexion est idempotente, et sans effet pour un compte hors du registre", async () => {
    const t = await connecter("y.tazi", "argos");
    await base().post("/api/auth/logout").set(auth(t)).expect(200);
    await base().post("/api/auth/logout").set(auth(t)).expect(200);
    expect((await compte("y.tazi"))?.online).toBe(false);
    // Jeton valide pour un nom que le registre ne connaît pas : rien à retirer.
    await base().post("/api/auth/logout").set(auth(await token("personne.ici", "pct_operations"))).expect(200);
  });

  it("une requête servie après la déconnexion ne remet pas le compte en ligne", async () => {
    const t = await connecter("y.tazi", "argos");
    await base().post("/api/auth/logout").set(auth(t)).expect(200);
    // Le jeton reste valide jusqu'à son expiration : un appel tardif du poste passe encore.
    await base().get("/api/iam/me").set(auth(t)).expect(200);
    expect((await compte("y.tazi"))?.online).toBe(false);
  });

  it("la déconnexion est journalisée au nom du compte, comme toute mutation", async () => {
    const t = await connecter("y.tazi", "argos");
    await base().post("/api/auth/logout").set(auth(t)).expect(200);
    const su = await token("su.test", "superadmin");
    const journal = (await base().get("/api/audit").query({ limit: "20" }).set(auth(su)).expect(200)).body as { actor: string; method: string; path: string }[];
    expect(journal.some((e) => e.actor === "y.tazi" && e.method === "POST" && e.path.endsWith("/auth/logout"))).toBe(true);
  });

  it("suspendre un compte le retire de la présence ; le réactiver ne le reconnecte pas", async () => {
    await connecter("y.tazi", "argos");
    const tazi = await compte("y.tazi");
    expect(tazi?.online).toBe(true);

    const su = await token("su.test", "superadmin");
    const suspendu = await base().post(`/api/iam/users/${tazi!.id}/active`).set(auth(su)).send({ active: false }).expect(201);
    expect(suspendu.body).toMatchObject({ status: "inactive", online: false });
    expect((await compte("y.tazi"))?.online).toBe(false);

    const reactive = await base().post(`/api/iam/users/${tazi!.id}/active`).set(auth(su)).send({ active: true }).expect(201);
    expect(reactive.body).toMatchObject({ status: "active", online: false });
  });

  it("un compte suspendu est refusé (401) malgré un jeton encore valide, et reste hors ligne ; réactivé, son jeton sert de nouveau", async () => {
    const t = await connecter("y.tazi", "argos");
    const tazi = await compte("y.tazi");
    const su = await token("su.test", "superadmin");
    await base().get("/api/iam/me").set(auth(t)).expect(200);
    await base().post(`/api/iam/users/${tazi!.id}/active`).set(auth(su)).send({ active: false }).expect(201);
    await base().get("/api/iam/me").set(auth(t)).expect(401);
    await base().get("/api/incidents").set(auth(t)).expect(401);
    expect((await compte("y.tazi"))?.online).toBe(false);
    await base().post(`/api/iam/users/${tazi!.id}/active`).set(auth(su)).send({ active: true }).expect(201);
    await base().get("/api/iam/me").set(auth(t)).expect(200);
  });

  it("supprimer un compte connecté le retire du registre, donc de la présence", async () => {
    const su = await token("su.test", "superadmin");
    const cree = await base().post("/api/iam/users").set(auth(su)).send({ matricule: "a.supprimer", nom: "À Supprimer", roles: ["strategic"] }).expect(201);
    await connecter("a.supprimer", cree.body.tempPassword as string);
    expect((await compte("a.supprimer"))?.online).toBe(true);

    await base().delete(`/api/iam/users/${cree.body.user.id as string}`).set(auth(su)).expect(200);
    const apres = await registre();
    expect(apres.some((u) => u.matricule === "a.supprimer")).toBe(false);
    expect(apres.filter((u) => u.online).map((u) => u.matricule)).not.toContain("a.supprimer");
  });
});

describe("Présence — un navigateur fermé se tait", () => {
  const enLigne = (users: UsersService, matricule: string) => users.list().find((u) => u.matricule === matricule)?.online;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sans requête pendant la fenêtre de présence, le compte n'est plus compté en ligne", () => {
    const users = new UsersService();
    const t0 = 1_800_000_000_000;
    const horloge = jest.spyOn(Date, "now").mockReturnValue(t0);
    expect(users.authenticate("y.tazi", "argos")).not.toBeNull();
    expect(enLigne(users, "y.tazi")).toBe(true);

    horloge.mockReturnValue(t0 + PRESENCE_WINDOW_MS - 1);
    expect(enLigne(users, "y.tazi")).toBe(true);
    horloge.mockReturnValue(t0 + PRESENCE_WINDOW_MS);
    expect(enLigne(users, "y.tazi")).toBe(false);
  });

  it("chaque requête authentifiée prolonge la présence d'une session ouverte", () => {
    const users = new UsersService();
    const t0 = 1_800_000_000_000;
    const horloge = jest.spyOn(Date, "now").mockReturnValue(t0);
    users.authenticate("y.tazi", "argos");

    horloge.mockReturnValue(t0 + PRESENCE_WINDOW_MS - 1);
    users.noteActivity("Y.Tazi");
    horloge.mockReturnValue(t0 + 2 * PRESENCE_WINDOW_MS - 2);
    expect(enLigne(users, "y.tazi")).toBe(true);
    // Le poste s'est tu plus longtemps que la fenêtre, puis reprend : la session est toujours la sienne.
    horloge.mockReturnValue(t0 + 4 * PRESENCE_WINDOW_MS);
    expect(enLigne(users, "y.tazi")).toBe(false);
    users.noteActivity("y.tazi");
    expect(enLigne(users, "y.tazi")).toBe(true);
  });

  it("une requête n'ouvre pas de session : sans connexion, pas de présence", () => {
    const users = new UsersService();
    users.noteActivity("h.alami");
    users.noteActivity("personne.ici");
    expect(enLigne(users, "h.alami")).toBe(false);
  });

  it("markOffline retire la présence et ne lève pas pour un compte inconnu", () => {
    const users = new UsersService();
    users.authenticate("y.tazi", "argos");
    users.markOffline("Y.TAZI");
    users.markOffline("y.tazi");
    expect(enLigne(users, "y.tazi")).toBe(false);
    expect(() => users.markOffline("personne.ici")).not.toThrow();
  });
});
