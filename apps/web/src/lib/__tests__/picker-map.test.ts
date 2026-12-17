import { describe, expect, it } from "vitest";
import type { LayerSpecification } from "maplibre-gl";
import { distKmExact, pointTowards, proposeNear } from "@/lib/geo";
import { CITY_LABELS_FROM_ZOOM, visiblePlaceLabels } from "@/lib/map/placeLabels";
import { circleRing, pickerLayerVisible } from "@/lib/map/plan";
import type { City, Province } from "@/lib/types";

const prov = (v: string, ll: [number, number]): Province => ({ v, region: "Marrakech-Safi", x: 0, y: 0, ll });
const city = (v: string, ll: [number, number], province = "Al Haouz"): City => ({ v, province, region: "Marrakech-Safi", ll }) as City;

describe("morgue mobile : un emplacement à 2–3 km de l'incident", () => {
  const center: [number, number] = [-8.0, 31.0];

  it("pointTowards pose le point à la distance demandée, dans la bonne direction", () => {
    const p = pointTowards(center, [-8.0, 31.5], 2.5);
    expect(distKmExact(center, p)).toBeCloseTo(2.5, 1);
    expect(p[1]).toBeGreaterThan(center[1]);
  });

  it("vers la localité la plus proche, à 2,5 km, quand elle est plus loin que 3 km", () => {
    const near = city("Asni", [-8.0, 31.1]); // ~11 km au nord
    const far = city("Amizmiz", [-8.3, 31.2]);
    const r = proposeNear(center, { cities: [far, near], provinces: [] });
    expect(r.towards).toBe("Asni");
    expect(r.km).toBe(2.5);
    expect(distKmExact(center, r.ll)).toBeCloseTo(2.5, 1);
  });

  it("une commune déjà entre 2 et 3 km est prise telle quelle", () => {
    const c = city("Ouirgane", [-8.0, 31.0225]); // ~2,5 km
    const r = proposeNear(center, { cities: [c], provinces: [] });
    expect(r.ll).toEqual(c.ll);
    expect(r.towards).toBe("Ouirgane");
    expect(r.km).toBeGreaterThanOrEqual(2);
    expect(r.km).toBeLessThanOrEqual(3);
  });

  it("s'écarte de la localité frappée elle-même et retire « (Province) » du nom", () => {
    const struck = city("Talat N'Yaaqoub", [-8.0, 31.001]);
    const other = city("Ijoukak (Al Haouz)", [-8.1, 31.0]);
    const r = proposeNear(center, { cities: [struck, other], provinces: [] });
    expect(r.towards).toBe("Ijoukak");
  });

  it("sans localité à moins de 40 km : vers le chef-lieu de province, sinon au nord", () => {
    const r = proposeNear(center, { cities: [], provinces: [prov("Taroudant", [-8.9, 30.47])] });
    expect(r.towards).toBe("Taroudant");
    expect(distKmExact(center, r.ll)).toBeCloseTo(2.5, 1);
    const n = proposeNear(center, { cities: [], provinces: [] });
    expect(n.towards).toBeUndefined();
    expect(n.ll[1]).toBeGreaterThan(center[1]);
  });
});

describe("carte d'une fenêtre de création", () => {
  it("les cercles de 2 et 3 km sont fermés et au bon rayon", () => {
    const ring = circleRing([-8, 31], 3, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    for (const p of ring) expect(distKmExact([-8, 31], p)).toBeCloseTo(3, 1);
  });

  it("sur le satellite, seuls les noms et les routes du plan restent", () => {
    const layer = (group: string | undefined, sourceLayer?: string) =>
      ({ id: "x", type: "line", source: "plan", ...(sourceLayer ? { "source-layer": sourceLayer } : {}), metadata: group ? { "argos:group": group } : undefined }) as unknown as LayerSpecification;
    expect(pickerLayerVisible(layer(undefined), true)).toBeNull();
    expect(pickerLayerVisible(layer("plan", "building"), false)).toBe(true);
    expect(pickerLayerVisible(layer("plan", "building"), true)).toBe(false);
    expect(pickerLayerVisible(layer("plan", "transportation"), true)).toBe(true);
    expect(pickerLayerVisible(layer("plan", "transportation_name"), true)).toBe(true);
    expect(pickerLayerVisible(layer("labels", "place"), true)).toBe(true);
  });

  it("hors ligne : provinces de loin, communes de près, une par case, dans le cadre seulement", () => {
    const provinces = [prov("Al Haouz", [-8.0, 31.3]), prov("Chichaoua", [-8.76, 31.54]), prov("Agadir", [-9.6, 30.4])];
    const cities = [city("Asni", [-7.98, 31.25]), city("Moulay Brahim", [-7.97, 31.29]), city("Amizmiz (Al Haouz)", [-8.24, 31.21])];
    const view = { west: -9, south: 31, east: -7.5, north: 32, zoom: 6 };
    const project = (ll: [number, number]) => ({ x: (ll[0] + 9) * 600, y: (32 - ll[1]) * 600 });
    expect(visiblePlaceLabels(provinces, cities, view, project).map((p) => p.name)).toEqual(["Al Haouz", "Chichaoua"]);
    const near = visiblePlaceLabels(provinces, cities, { ...view, zoom: CITY_LABELS_FROM_ZOOM }, project, { cell: [130, 60] });
    // Asni et Moulay Brahim tombent dans la même case : un seul nom.
    expect(near.map((p) => p.name)).toEqual(["Asni", "Amizmiz"]);
    expect(near.every((p) => p.tier === "city")).toBe(true);
    expect(visiblePlaceLabels(provinces, cities, { ...view, zoom: 9 }, project, { max: 1 })).toHaveLength(1);
  });
});

describe("ouverture de la carte autour d'un incident", () => {
  const center: [number, number] = [-8.0, 31.0];
  const kmOf = (b: [[number, number], [number, number]]) => ((b[1][1] - b[0][1]) * 111.32) / 2;

  it("morgue mobile à 2,5 km : le cadre contient les cercles de 2 et 3 km", async () => {
    const { contextBounds } = await import("@/lib/map/plan");
    const b = contextBounds([-8.0, 31.0225], center, [2, 3]);
    expect(b).not.toBeNull();
    expect(kmOf(b!)).toBeCloseTo(3, 1);
  });

  it("abri à 8 km : le cadre va jusqu'au point, au-delà du cercle de 3 km, sans viser celui de 15 km", async () => {
    const { contextBounds } = await import("@/lib/map/plan");
    const b = contextBounds([-8.0, 31.072], center, [3, 15]);
    expect(kmOf(b!)).toBeCloseTo(8, 0);
  });

  it("sans point, pas de cadre", async () => {
    const { contextBounds } = await import("@/lib/map/plan");
    expect(contextBounds(null, center, [2, 3])).toBeNull();
  });
});
