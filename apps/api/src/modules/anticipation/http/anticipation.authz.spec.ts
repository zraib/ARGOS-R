// ============================================================================
// IRIS — anticipation via HTTP : qui lit quoi, et ce qui manque à la réponse
// ============================================================================

import "reflect-metadata";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import type { ProjectionsView, QuakeImpactView, QuakesView, RegionForecastView, WatchView } from "@/modules/anticipation/application/anticipation.service";
import { watchDays } from "@/modules/anticipation/domain/outlook";
import { HAZARD_FEEDS, type HazardFeeds } from "@/modules/anticipation/ports/anticipation.ports";

const AT = new Date().toISOString();
const DAYS = watchDays(new Date());
const FEEDS: HazardFeeds = {
  weather: async () => ({ ok: true, at: AT, data: [{ province: "Al Haouz", days: DAYS.map((date, i) => ({ date, tmax: 20, tmin: 8, rain: i === 1 ? 95 : 0, rainProb: 90, wind: 20, gust: 40, snow: 0, humidity: 60 })) }] }),
  rivers: async () => ({ ok: true, at: AT, data: [] }),
  quakes: async () => ({ ok: true, at: AT, data: [{ id: "q1", time: new Date(Date.now() - 3_600_000).toISOString(), mag: 6.4, depth: 12, place: "MOROCCO", ll: [-8.0, 31.3] }] }),
};

describe("Anticipation — droits et contenu via HTTP", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const token = async (role: string, username = `a-${role}`) => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return { Authorization: `Bearer ${res.body.access_token as string}` };
  };
  const get = async <T>(who: Record<string, string>, path: string) => (await base().get(`/api/anticipation/${path}`).set(who).expect(200)).body as T;

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(HAZARD_FEEDS).useValue(FEEDS).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuse sans compte, et à un rôle qui ne suit pas les aléas", async () => {
    await base().get("/api/anticipation/watch").expect(401);
    for (const role of ["resp_hospital", "resp_shelter", "resp_morgue"]) {
      const who = await token(role);
      for (const path of ["watch", "forecast?region=Marrakech-Safi", "projections", "quakes", "quakes/q1"]) await base().get(`/api/anticipation/${path}`).set(who).expect(403);
    }
  });

  it("le COIA lit le tableau, ses moyens, ses plans et ce qui manque", async () => {
    const view = await get<WatchView>(await token("coia"), "watch");
    expect(view.regions).toHaveLength(12);
    expect(view.provinces).toHaveLength(75);
    expect(view.regions[0]).toMatchObject({ region: "Marrakech-Safi", level: 4 });
    expect(view.regions[0].means.units!.total).toBeGreaterThan(0);
    expect(view.regions[0].cover).toBeDefined();
    expect(view.gaps.every((g) => g.level >= 3)).toBe(true);
  });

  it("le Wali, civil, voit l'aléa et ne lit aucune unité militaire", async () => {
    const civil = await get<WatchView>(await token("wali"), "watch");
    const military = await get<WatchView>(await token("coia"), "watch");
    const units = (v: WatchView) => v.regions.reduce((n, r) => n + (r.means.units?.total ?? 0), 0);
    expect(civil.regions[0].level).toBe(4);
    expect(units(civil)).toBeLessThan(units(military));
    const impact = await get<QuakeImpactView>(await token("wali"), "quakes/q1");
    const seen = (await base().get("/api/units").set(await token("wali"))).body as { id: string }[];
    const mine = new Set(Array.isArray(seen) ? seen.map((u) => u.id) : []);
    expect(impact.sites.filter((s) => s.kind === "unit" && !mine.has(s.id))).toEqual([]);
  });

  it("un séisme rend les provinces, les moyens et les répliques ; les séismes, leur lieu", async () => {
    const who = await token("coia");
    const impact = await get<QuakeImpactView>(who, "quakes/q1");
    expect(impact.provinces[0]).toMatchObject({ province: "Al Haouz" });
    expect(impact.sites.length).toBeGreaterThan(0);
    expect(impact.aftershocks.length).toBeGreaterThan(0);
    expect((await get<QuakesView>(who, "quakes")).quakes[0]).toMatchObject({ id: "q1", region: "Marrakech-Safi" });
  });

  it("la prévision d'une région demande une région du pays", async () => {
    const who = await token("coia");
    expect((await get<RegionForecastView>(who, "forecast?region=Marrakech-Safi")).provinces.map((p) => p.province)).toContain("Al Haouz");
    await base().get("/api/anticipation/forecast").set(who).expect(400);
    await base().get("/api/anticipation/forecast?region=Atlantide").set(who).expect((r) => { if (![400, 404].includes(r.status)) throw new Error(`reçu ${r.status}`); });
    await base().get("/api/anticipation/quakes/inconnu").set(who).expect(404);
  });

  it("les capacités projetées suivent les droits de chaque registre", async () => {
    const keys = (v: ProjectionsView) => v.series.map((s) => s.key);
    expect(keys(await get<ProjectionsView>(await token("coia"), "projections"))).toEqual(["beds", "icu", "shelters", "morgues"]);
    for (const role of ["pct_chef", "wali"]) {
      const who = await token(role);
      const open = Object.keys(((await base().get("/api/capacity/history?hours=24").set(who)).body.readings ?? []).at(-1) ?? {});
      expect(keys(await get<ProjectionsView>(who, "projections")).filter((k) => !open.includes(k))).toEqual([]);
    }
  });
});
