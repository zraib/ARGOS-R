import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";

// ============================================================================
// Le relais /llm (runtime IA de l'hôte) était ouvert à quiconque joignait la
// station. Traefik demande désormais à l'API, avant chaque appel, si la
// session présentée est valide : 204 laisse passer, 401 refuse.
// ============================================================================

describe("IAM — contrôle d'accès du relais /llm", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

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

  it("refuse sans session (401)", async () => {
    await base().get("/api/auth/llm-access").expect(401);
  });

  it("refuse un jeton fabriqué avec une autre clé (401)", async () => {
    const forged = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJpbnRydXMiLCJyb2xlIjoic3VwZXJhZG1pbiJ9.c2lnbmF0dXJlLWZhdXNzZQ";
    await base().get("/api/auth/llm-access").set("Authorization", `Bearer ${forged}`).expect(401);
  });

  it("laisse passer une session valide (204)", async () => {
    const login = await base().post("/api/auth/login").send({ matricule: "h.alami", password: "argos" }).expect(201);
    await base().get("/api/auth/llm-access").set("Authorization", `Bearer ${login.body.access_token as string}`).expect(204);
  });
});
