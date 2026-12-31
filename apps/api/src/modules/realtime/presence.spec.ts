import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { RealtimeService } from "@/modules/realtime/realtime.service";

// La présence EST la connexion : on est en ligne tant que son flux est ouvert.

describe("Temps réel — présence", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  let admin: string;
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    admin = (await base().post("/api/auth/dev-token").send({ username: "m.zraib", role: "superadmin" }).expect(201)).body.access_token as string;
  });

  afterAll(async () => app.close());

  describe("la présence EST la connexion", () => {
    it("personne n'est en ligne tant qu'aucun flux n'est ouvert", async () => {
      const res = await base().get("/api/comms/presence").set(bearer(admin)).expect(200);
      expect(res.body.online).toEqual([]);
    });

    it("deux onglets d'un même compte font UN présent, pas deux", () => {
      // Compter les flux ferait gonfler l'effectif apparent du poste de
      // commandement — un chef verrait douze officiers là où six travaillent.
      const rt = app.get(RealtimeService);
      const a = rt.open("y.tazi", "pct_chef");
      const b = rt.open("y.tazi", "pct_chef");
      const c = rt.open("h.alami", "admin");

      const en = rt.online();
      expect(en).toHaveLength(2);
      expect(en.find((u) => u.matricule === "y.tazi")?.sessions).toBe(2);

      // Fermer UN onglet ne fait pas disparaître l'officier.
      a.close();
      expect(rt.online().find((u) => u.matricule === "y.tazi")?.sessions).toBe(1);
      b.close();
      expect(rt.online().map((u) => u.matricule)).toEqual(["h.alami"]);
      c.close();
      expect(rt.online()).toEqual([]);
    });

    it("un départ est POUSSÉ aux flux restants", (done) => {
      // Sans cela la liste des présents se figerait à l'état du chargement, et
      // l'on croirait joignable quelqu'un qui est parti.
      const rt = app.get(RealtimeService);
      const reste = rt.open("h.alami", "admin");
      const part = rt.open("y.tazi", "pct_chef");

      const vus: string[][] = [];
      const sub = reste.events.subscribe((e) => {
        if (e.kind !== "presence") return;
        vus.push(e.online.map((u) => u.matricule));
        if (vus.length === 1) {
          expect(vus[0]).not.toContain("y.tazi");
          sub.unsubscribe();
          reste.close();
          done();
        }
      });
      part.close();
    });
  });
});
