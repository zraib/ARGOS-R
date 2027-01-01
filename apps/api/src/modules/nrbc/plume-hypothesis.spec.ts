// ============================================================================
// IRIS — le panache d'une hypothèse via HTTP (ADR 0105) : les gabarits d'un
// incident, tracés pour un rejet qu'on suppose
// ============================================================================

import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "@/app.module";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { SUBSTANCES } from "@/modules/nrbc/infrastructure/substances.data";

interface Zone {
  properties: { model: string; level: string; kind: string; radiusKm: number | null; reachKm: number | null; lowWind: boolean };
  geometry: { coordinates: [number, number][][] };
}

describe("Le panache d'une hypothèse", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = async (role: string, username: string) => {
    const key = `${role}/${username}`;
    if (!tokens.has(key)) {
      const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
      tokens.set(key, res.body.access_token as string);
    }
    return { Authorization: `Bearer ${tokens.get(key)}` };
  };
  /** Mohammédia, vent de nord-ouest à 18 km/h : la fiche de démonstration. */
  const MOHAMMEDIA = { ll: "-7.38,33.69", windKmh: "18", windFromDeg: "315" };
  const plume = async (query: Record<string, string>, role = "far_planification", who = "demo-planif") => base().get("/api/nrbc/plume").query(query).set(await as(role, who));
  const zones = (body: { fc: { features: Zone[] } }, model: string) => body.fc.features.filter((z) => z.properties.model === model);

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ApiPipe());
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it("trace les deux référentiels pour une substance du catalogue, sans rien lire d'un incident ni d'une prévision", async () => {
    const res = await plume({ ...MOHAMMEDIA, substanceId: "ammonia", spill: "large" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      incidentId: null,
      spill: "large",
      substance: { id: "ammonia", un: "1005", hasErgDistances: true },
      wind: { speedKmh: 18, fromDeg: 315, time: null, isDay: true },
      models: ["atp45", "erg"],
    });
    // ERG 2024, ammoniac, grand déversement, de jour : isoler 305 m, protéger 1,61 km sous le vent.
    const ammonia = SUBSTANCES.find((s) => s.id === "ammonia")!;
    const erg = zones(res.body, "erg");
    expect(erg.map((z) => [z.properties.level, z.properties.radiusKm, z.properties.reachKm])).toEqual([
      ["danger", ammonia.large!.isolationM / 1000, null],
      ["protection", null, ammonia.large!.protectDayKm],
    ]);
    // ATP-45 au-dessus de 10 km/h : un disque de 2 km et un secteur de 10 km.
    expect(zones(res.body, "atp45").map((z) => [z.properties.level, z.properties.kind, z.properties.lowWind])).toEqual([
      ["danger", "circle", false],
      ["protection", "wedge", false],
    ]);
    // Chaque contour se ferme : la carte et la fiche le tracent tel quel.
    for (const z of res.body.fc.features as Zone[]) {
      const ring = z.geometry.coordinates[0];
      expect(ring[ring.length - 1]).toEqual(ring[0]);
    }
  });

  it("de nuit, l'ERG porte plus loin ; un petit déversement, moins", async () => {
    const ammonia = SUBSTANCES.find((s) => s.id === "ammonia")!;
    const reach = async (over: Record<string, string>) => {
      const res = await plume({ ...MOHAMMEDIA, substanceId: "ammonia", models: "erg", ...over });
      return zones(res.body, "erg").find((z) => z.properties.level === "protection")?.properties.reachKm;
    };
    expect(await reach({ spill: "large", night: "true" })).toBe(ammonia.large!.protectNightKm);
    expect(await reach({ spill: "small" })).toBe(ammonia.small!.protectDayKm);
    expect(ammonia.large!.protectNightKm).toBeGreaterThan(ammonia.large!.protectDayKm);
  });

  it("sans substance, seul le gabarit générique se trace, et l'ampleur par défaut est la prudente", async () => {
    const res = await plume(MOHAMMEDIA);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ substance: null, spill: "large", models: ["atp45"] });
    expect(zones(res.body, "erg")).toEqual([]);
  });

  it("sous 10 km/h, le vent ne porte plus un secteur : une vigilance tout autour, et un axe qui ne se pose pas en périmètre", async () => {
    const res = await plume({ ...MOHAMMEDIA, windKmh: "6" });
    expect(zones(res.body, "atp45").map((z) => [z.properties.level, z.properties.kind, z.properties.lowWind])).toEqual([
      ["danger", "circle", false],
      ["vigilance", "circle", false],
      ["protection", "wedge", true],
    ]);
  });

  it("refuse, dans la langue du lecteur, ce qui ne se calcule pas", async () => {
    const refusal = async (query: Record<string, string>) => {
      const res = await plume(query);
      return [res.status, res.body.message];
    };
    expect(await refusal({ windKmh: "18", windFromDeg: "315" })).toEqual([400, "Le rejet a besoin d'un point sur la carte."]);
    expect(await refusal({ ...MOHAMMEDIA, ll: "-7.38" })).toEqual([400, "Le rejet a besoin d'un point sur la carte."]);
    expect(await refusal({ ...MOHAMMEDIA, windKmh: "240" })).toEqual([400, "La vitesse du vent va de 0 à 200 km/h."]);
    expect(await refusal({ ll: MOHAMMEDIA.ll, windFromDeg: "315" })).toEqual([400, "La vitesse du vent va de 0 à 200 km/h."]);
    expect(await refusal({ ...MOHAMMEDIA, windFromDeg: "360" })).toEqual([400, "La direction du vent va de 0 à 359 degrés."]);
    expect(await refusal({ ...MOHAMMEDIA, spill: "citerne" })).toEqual([400, "Ampleur du déversement inconnue."]);
    expect((await plume({ ...MOHAMMEDIA, substanceId: "kryptonite" })).status).toBe(400);
    const en = await base().get("/api/nrbc/plume").query({ ...MOHAMMEDIA, spill: "citerne" }).set(await as("far_planification", "demo-planif")).set("Accept-Language", "en");
    expect(en.body.message).toBe("Unknown spill size.");
  });

  it("se lit avec le droit de lire le NRBC, et pas sans compte", async () => {
    expect((await base().get("/api/nrbc/plume").query(MOHAMMEDIA)).status).toBe(401);
    expect((await plume(MOHAMMEDIA, "wali", "w.casa")).status).toBe(200);
  });
});
