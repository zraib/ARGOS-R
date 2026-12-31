// ============================================================================
// IRIS — le fil des événements suit la portée de chacun (ADR 0076), via HTTP
//
// Six lignes : deux opérations, un moyen militaire de l'une d'elles, le compte
// rendu d'une entité, une unité d'une autre région, une décision nationale.
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { DomainService } from "@/modules/domain/domain.service";

const HAOUZ = "INC-2616";
const FUITE = "INC-2612";

describe("Le fil des événements", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const lit = async (role: string, username: string) => {
    const jeton = (await base().post("/api/auth/dev-token").send({ username, role }).expect(201)).body.access_token as string;
    const lignes = (await base().get("/api/feed").set({ Authorization: `Bearer ${jeton}` }).expect(200)).body as { txt: string }[];
    return lignes.map((l) => l.txt).filter((t) => t.startsWith("essai"));
  };

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    await app.init();
    const domain = app.get(DomainService);
    domain.pushFeed("essai national");
    domain.pushFeed("essai unité de Kénitra", undefined, undefined, { kind: "unit", id: "U6" });
    domain.pushFeed("essai compte rendu de l'abri d'Amizmiz", undefined, undefined, { kind: "shelter", id: "AB-01" });
    domain.pushFeed("essai HMC du séisme", undefined, HAOUZ, { kind: "field_hospital", id: "FH-1" });
    domain.pushFeed("essai séisme", undefined, HAOUZ);
    domain.pushFeed("essai fuite", undefined, FUITE);
  }, 60_000);

  afterAll(() => app.close());

  it("le COIA lit le pays entier, du plus récent au plus ancien", async () => {
    expect(await lit("coia", "a.berrami")).toEqual([
      "essai fuite", "essai séisme", "essai HMC du séisme", "essai compte rendu de l'abri d'Amizmiz", "essai unité de Kénitra", "essai national",
    ]);
  });

  it("le PC tactique du séisme lit son opération, les entités qui la servent et les décisions nationales", async () => {
    expect(await lit("pct_chef", "m.kettani")).toEqual(["essai séisme", "essai HMC du séisme", "essai compte rendu de l'abri d'Amizmiz", "essai national"]);
  });

  it("le Wali lit sa région, sans le moyen militaire que le PC FAR ne lui a pas montré", async () => {
    expect(await lit("wali", "w.marrakech")).toEqual(["essai séisme", "essai compte rendu de l'abri d'Amizmiz", "essai national"]);
    expect(await lit("wali", "w.casa")).toEqual(["essai fuite", "essai national"]);
  });

  it("un responsable lit ce qui touche son entité et les opérations qu'il voit", async () => {
    expect(await lit("resp_shelter", "r.tahiri")).toEqual(expect.arrayContaining(["essai séisme", "essai compte rendu de l'abri d'Amizmiz", "essai national"]));
    // L'unité U3 sert le séisme : son commandant suit l'opération, pas les comptes rendus des autres entités.
    expect(await lit("resp_unit", "n.fassi")).toEqual(["essai séisme", "essai HMC du séisme", "essai national"]);
  });
});
