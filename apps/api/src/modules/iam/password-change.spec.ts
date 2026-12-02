import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// Changement de mot de passe — les deux règles du serveur.
//
//   (a) le nouveau mot de passe diffère du secret en cours : le code
//       provisoire au premier login, le mot de passe actuel ensuite ;
//   (b) hors premier login, le mot de passe actuel est exigé — une session
//       laissée ouverte sur un poste ne suffit pas à s'approprier le compte.
//
// Le premier login, lui, ne redemande rien : la session vient d'être ouverte
// avec le code provisoire. Et changer son mot de passe ne lève pas une
// suspension : seul un administrateur réactive un compte.
// ============================================================================

describe("IAM — changement de mot de passe", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const connecter = (matricule: string, password: string) => base().post("/api/auth/login").send({ matricule, password });
  const changer = (t: string, body: Record<string, unknown>) => base().post("/api/auth/change-password").set(auth(t)).send(body);

  const ACTUEL_FAUX = { statusCode: 400, error: "Bad Request", code: "current_password_invalid", message: "Mot de passe actuel incorrect." };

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

  describe("premier login (code provisoire)", () => {
    let jeton: string;

    it("le code provisoire ouvre la session et impose le changement", async () => {
      const login = await connecter("n.fassi", "A7X2-K9D3").expect(201);
      expect(login.body.mustChangePassword).toBe(true);
      jeton = login.body.access_token as string;
    });

    it("(a) refuse le code provisoire lui-même comme nouveau mot de passe", async () => {
      const res = await changer(jeton, { newPassword: "A7X2-K9D3" }).expect(400);
      expect(res.body).toMatchObject({ code: "password_unchanged", message: "Le nouveau mot de passe doit être différent du code provisoire." });
      // Rien n'a changé : le code vaut toujours, le changement reste dû.
      expect((await connecter("n.fassi", "A7X2-K9D3").expect(201)).body.mustChangePassword).toBe(true);
    });

    it("un secret actuel présenté doit être le bon, même au premier login", async () => {
      expect((await changer(jeton, { newPassword: "motdepasse1", currentPassword: "AAAA-BBBB" }).expect(400)).body).toEqual(ACTUEL_FAUX);
    });

    it("pose le mot de passe SANS redemander le code : le compte est activé", async () => {
      await changer(jeton, { newPassword: "motdepasse1" }).expect(201);
      expect((await connecter("n.fassi", "motdepasse1").expect(201)).body.mustChangePassword).toBe(false);
      await connecter("n.fassi", "A7X2-K9D3").expect(401);
    });

    it("le code provisoire, présenté comme secret actuel, est accepté au premier login", async () => {
      const login = await connecter("r.idrissi", "Z9C1-H5R7").expect(201);
      await changer(login.body.access_token as string, { newPassword: "motdepasse9", currentPassword: "Z9C1-H5R7" }).expect(201);
      await connecter("r.idrissi", "motdepasse9").expect(201);
    });
  });

  describe("compte ayant déjà son mot de passe (page profil)", () => {
    let jeton: string;

    beforeAll(async () => {
      jeton = (await connecter("n.fassi", "motdepasse1").expect(201)).body.access_token as string;
    });

    it("(b) refuse sans le mot de passe actuel", async () => {
      expect((await changer(jeton, { newPassword: "motdepasse2" }).expect(400)).body).toEqual(ACTUEL_FAUX);
      expect((await changer(jeton, { newPassword: "motdepasse2", currentPassword: "" }).expect(400)).body).toEqual(ACTUEL_FAUX);
    });

    it("(b) refuse avec un mot de passe actuel faux — même réponse que s'il manquait", async () => {
      expect((await changer(jeton, { newPassword: "motdepasse2", currentPassword: "pas-le-bon" }).expect(400)).body).toEqual(ACTUEL_FAUX);
      // L'ancien code provisoire n'est plus un secret du compte.
      expect((await changer(jeton, { newPassword: "motdepasse2", currentPassword: "A7X2-K9D3" }).expect(400)).body).toEqual(ACTUEL_FAUX);
      // Le mot de passe n'a pas bougé.
      await connecter("n.fassi", "motdepasse1").expect(201);
      await connecter("n.fassi", "motdepasse2").expect(401);
    });

    it("(a) refuse un nouveau mot de passe identique à l'actuel", async () => {
      const res = await changer(jeton, { newPassword: "motdepasse1", currentPassword: "motdepasse1" }).expect(400);
      expect(res.body).toMatchObject({ code: "password_unchanged", message: "Le nouveau mot de passe doit être différent du mot de passe actuel." });
    });

    it("change le mot de passe avec le bon mot de passe actuel : l'ancien ne vaut plus", async () => {
      await changer(jeton, { newPassword: "motdepasse2", currentPassword: "motdepasse1" }).expect(201);
      await connecter("n.fassi", "motdepasse2").expect(201);
      await connecter("n.fassi", "motdepasse1").expect(401);
    });

    it("le corps est validé : mot de passe trop court, champ inconnu ou mal typé (400)", async () => {
      await changer(jeton, { newPassword: "court", currentPassword: "motdepasse2" }).expect(400);
      await changer(jeton, { newPassword: "motdepasse3", currentPassword: 12345678 }).expect(400);
      await changer(jeton, { newPassword: "motdepasse3", currentPassword: "motdepasse2", role: "superadmin" }).expect(400);
      await connecter("n.fassi", "motdepasse2").expect(201);
    });
  });

  describe("compte suspendu", () => {
    it("un jeton encore valide ne permet plus de changer le mot de passe, et la suspension tient", async () => {
      const su = (await base().post("/api/auth/dev-token").send({ username: "su.test", role: "superadmin" }).expect(201)).body.access_token as string;
      const cree = await base().post("/api/iam/users").set(auth(su)).send({ matricule: "a.suspendre", nom: "À Suspendre", roles: ["strategic"] }).expect(201);
      const id = cree.body.user.id as string;
      const premier = (await connecter("a.suspendre", cree.body.tempPassword as string).expect(201)).body.access_token as string;
      await changer(premier, { newPassword: "motdepasse1" }).expect(201);
      const jeton = (await connecter("a.suspendre", "motdepasse1").expect(201)).body.access_token as string;

      await base().post(`/api/iam/users/${id}/active`).set(auth(su)).send({ active: false }).expect(201);
      // Le jeton du compte suspendu est refusé : le mot de passe ne change pas.
      await changer(jeton, { newPassword: "motdepasse2", currentPassword: "motdepasse1" }).expect(401);

      const registre = (await base().get("/api/iam/users").set(auth(su)).expect(200)).body as { id: string; status: string }[];
      expect(registre.find((u) => u.id === id)?.status).toBe("inactive");
      // Suspendu, le compte ne se reconnecte pas.
      await connecter("a.suspendre", "motdepasse1").expect(401);
      // Réactivé par un administrateur, il retrouve l'accès avec son mot de passe, inchangé.
      await base().post(`/api/iam/users/${id}/active`).set(auth(su)).send({ active: true }).expect(201);
      await connecter("a.suspendre", "motdepasse2").expect(401);
      await connecter("a.suspendre", "motdepasse1").expect(201);
    });
  });

  describe("essais du mot de passe actuel", () => {
    it("dix mots de passe actuels faux ferment la route pour ce compte (429), même au bon mot de passe", async () => {
      const jeton = (await connecter("y.tazi", "argos").expect(201)).body.access_token as string;
      for (let i = 0; i < 10; i++) {
        await changer(jeton, { newPassword: "motdepasse5", currentPassword: `essai-${i}` }).expect(400);
      }
      await changer(jeton, { newPassword: "motdepasse5", currentPassword: "argos" }).expect(429);
      await connecter("y.tazi", "argos").expect(201);
    });

    it("la borne est par compte : un autre compte change son mot de passe normalement", async () => {
      const jeton = (await connecter("n.fassi", "motdepasse2").expect(201)).body.access_token as string;
      await changer(jeton, { newPassword: "motdepasse4", currentPassword: "motdepasse2" }).expect(201);
    });

    it("un refus « identique à l'actuel » ne compte pas comme un essai", async () => {
      const jeton = (await connecter("n.fassi", "motdepasse4").expect(201)).body.access_token as string;
      for (let i = 0; i < 12; i++) {
        const res = await changer(jeton, { newPassword: "motdepasse4", currentPassword: "motdepasse4" }).expect(400);
        expect(res.body.code).toBe("password_unchanged");
      }
      await changer(jeton, { newPassword: "motdepasse6", currentPassword: "motdepasse4" }).expect(201);
    });
  });
});
