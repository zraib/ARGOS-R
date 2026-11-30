import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// La configuration de la station déployée : NODE_ENV=production avec
// AUTH_MODE=dev (comptes gérés). `POST /auth/dev-token` y délivrait un jeton
// pour N'IMPORTE QUEL nom et N'IMPORTE QUEL rôle, superadmin compris, sans mot
// de passe. Il doit y être refusé, alors que la connexion par mot de passe
// continue de fonctionner. La station ne naît qu'avec le compte fondateur, et
// son code initial vient de la configuration, jamais du code source.
// ============================================================================

describe("IAM — dev-token fermé en production", () => {
  let app: INestApplication;
  const saved = { ...process.env };
  const base = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.NODE_ENV = "production";
    process.env.AUTH_MODE = "dev";
    process.env.AUTH_DEV_SECRET = "q8VnF3tYk2Lw9Rz0Hc6Bx4Pm1Js7Ud5Ea8Gi2Ko0Nt3";
    process.env.FOUNDER_INITIAL_CODE = "K7QP-3XMV";
    delete process.env.SEED_DEMO_ACCOUNTS;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env = { ...saved };
  });

  it("refuse d'émettre un jeton superadmin sans mot de passe (403)", async () => {
    await base().post("/api/auth/dev-token").send({ username: "intrus", role: "superadmin" }).expect(403);
  });

  it("le fondateur entre avec le code configuré, puis doit poser son mot de passe", async () => {
    await base().post("/api/auth/login").send({ matricule: "m.zraib", password: "ARGOS-2026" }).expect(401);
    const res = await base().post("/api/auth/login").send({ matricule: "m.zraib", password: "K7QP-3XMV" }).expect(201);
    expect(res.body.access_token).toEqual(expect.any(String));
    expect(res.body.mustChangePassword).toBe(true);
  });

  it("aucun compte de démonstration n'existe : leurs secrets publiés n'ouvrent rien", async () => {
    await base().post("/api/auth/login").send({ matricule: "h.alami", password: "argos" }).expect(401);
    await base().post("/api/auth/login").send({ matricule: "w.casa", password: "WALI-2026" }).expect(401);
  });
});
