// ============================================================================
// IRIS — relevés de capacité via HTTP : chaque série selon les droits
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { CapacityHistoryView } from "@/modules/capacity-history/application/capacity-history.service";
import { UsersService } from "@/modules/iam/users.service";

describe("Relevés de capacité — droits et contenu via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const token = async (role: string, username = `t-${role}`) => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return { Authorization: `Bearer ${res.body.access_token as string}` };
  };
  const read = async (who: Record<string, string>, query = "") => (await base().get(`/api/capacity/history${query}`).set(who).expect(200)).body as CapacityHistoryView;
  const series = (v: CapacityHistoryView) => Object.keys(v.readings[v.readings.length - 1] ?? {}).filter((k) => k !== "at").sort();

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    app.get(UsersService).create("superadmin", "test", { matricule: "ru.releves", nom: "Kettani", roles: ["resp_unit"], assignments: { unit: "U3" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuse sans compte", async () => {
    await base().get("/api/capacity/history").expect(401);
  });

  it("l'administrateur lit toutes les séries, sur sept jours par défaut", async () => {
    const view = await read(await token("admin", "h.alami"));
    expect(view.hours).toBe(168);
    expect(series(view)).toEqual(["beds", "field", "icu", "morgues", "people", "shelters", "units", "vehicles"]);
    expect(view.readings.length).toBeGreaterThan(100);
  });

  it("le dernier point dit le chiffre que les registres affichent", async () => {
    const admin = await token("admin", "h.alami");
    const view = await read(admin, "?hours=24");
    const last = view.readings[view.readings.length - 1];
    const units = (await base().get("/api/units").set(admin).expect(200)).body as { dispo: string; eff: number }[];
    expect(last.units?.deployed).toBe(units.filter((u) => u.dispo === "deployed").reduce((n, u) => n + u.eff, 0));
    const hospitals = (await base().get("/api/hospitals").set(admin).expect(200)).body as { reportedAt?: string; occ: number }[];
    expect(last.beds?.used).toBe(hospitals.filter((h) => h.reportedAt).reduce((n, h) => n + h.occ, 0));
  });

  it("un responsable de morgue ne lit que ce que son rôle ouvre", async () => {
    const view = await read(await token("resp_morgue"));
    expect(series(view)).toContain("morgues");
    expect(series(view)).not.toContain("beds");
  });

  it("un responsable d'unité ne reçoit pas le total du personnel de la station", async () => {
    expect(series(await read(await token("resp_unit", "ru.releves")))).not.toContain("people");
  });

  it("refuse une durée hors limites", async () => {
    const admin = await token("admin", "h.alami");
    await base().get("/api/capacity/history?hours=0").set(admin).expect(400);
    await base().get("/api/capacity/history?hours=9999").set(admin).expect(400);
  });
});
