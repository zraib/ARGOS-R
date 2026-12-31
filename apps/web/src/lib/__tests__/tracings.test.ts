import { describe, expect, it } from "vitest";
import {
  addPoint,
  boundsOf,
  byOperation,
  circleRing,
  cuts,
  draftMeasure,
  draftOf,
  draftProblem,
  movePoint,
  newDraft,
  obstaclesOf,
  readPoint,
  removePoint,
  reshape,
  routesCutBy,
  shapeBody,
  sortTracings,
  standingOf,
  thin,
  within,
  type TracingView,
} from "@/lib/tracings";
import { haversineKm } from "@/lib/map/routing";
import type { LngLat } from "@/lib/map/vue";

const at = "2026-12-31T10:00:00.000Z";
const step = { step: "active" as const, at, by: "PCT-01", byName: "Cne M. Kettani", byRole: "pct_chef" };
const tracing = (over: Partial<TracingView>): TracingView => ({
  id: "TRC-1", incidentId: "INC-1", kind: "perimeter", rule: "forbidden", name: "Zone", points: [[-8.44, 31.06]], radiusM: 1000, state: "active", desk: "pct", steps: [step], may: [], ...over,
});
const center: LngLat = [-8.44, 31.06];
/** Une route ouest-est qui passe par le centre de la zone. */
const road = tracing({ id: "TRC-2", kind: "route", rule: "evacuation", name: "Sortie est", radiusM: undefined, points: [[-8.5, 31.06], [-8.38, 31.06]] });
const block = (ll: LngLat, over: Partial<TracingView> = {}) => tracing({ id: "TRC-3", kind: "roadblock", rule: "closed", name: "Barrage", radiusM: undefined, points: [ll], ...over });

describe("dessiner un tracé", () => {
  it("un cercle et un barrage tiennent en un point, un contour et une route s'allongent", () => {
    const circle = addPoint(addPoint(newDraft("perimeter"), [-8, 31]), center);
    expect(circle.pts).toEqual([center]);
    expect(addPoint(addPoint(newDraft("roadblock"), [-8, 31]), center).pts).toEqual([center]);
    expect(addPoint(addPoint(newDraft("route"), [-8, 31]), center).pts).toHaveLength(2);
  });

  it("dit ce qui manque, puis que la forme est bonne", () => {
    const outline = reshape(newDraft("perimeter"), "outline");
    expect(draftProblem(newDraft("roadblock"))).toBe("point");
    expect(draftProblem(outline)).toBe("outline");
    expect(draftProblem(addPoint(newDraft("route"), center))).toBe("route");
    const square = [[0, 0], [0, 1], [1, 1], [1, 0]].reduce((d, p) => addPoint(d, p as LngLat), outline);
    expect(draftProblem(square)).toBeNull();
    const bow = [[0, 0], [1, 1], [1, 0], [0, 1]].reduce((d, p) => addPoint(d, p as LngLat), outline);
    expect(draftProblem(bow)).toBe("crossing");
    expect(draftProblem(removePoint(bow, 1))).toBeNull();
  });

  it("changer un point oublie la route calculée pour les anciens", () => {
    const d = { ...newDraft("route"), pts: [[0, 0], [1, 1]] as LngLat[], line: [[0, 0], [0.5, 0.2], [1, 1]] as LngLat[] };
    expect(movePoint(d, 1, [1, 2]).line).toBeUndefined();
    expect(shapeBody(d).line).toHaveLength(3);
    expect(shapeBody(movePoint(d, 1, [1, 2]))).toEqual({ points: [[0, 0], [1, 2]] });
  });

  it("envoie le rayon d'un cercle, et la mesure suit", () => {
    const d = { ...addPoint(newDraft("perimeter"), [-8.4400001234, 31.06]), radiusM: 1000 };
    expect(shapeBody(d)).toEqual({ points: [[-8.44, 31.06]], radiusM: 1000 });
    expect(draftMeasure(d).areaKm2).toBeCloseTo(Math.PI, 5);
    expect(draftMeasure(newDraft("route"))).toEqual({});
  });

  it("reprend la forme d'un tracé existant", () => {
    expect(draftOf(tracing({}))).toMatchObject({ shape: "circle", radiusM: 1000, editing: "TRC-1", incidentId: "INC-1" });
    expect(draftOf(tracing({ radiusM: undefined, points: [[0, 0], [0, 1], [1, 1]] }))).toMatchObject({ shape: "outline" });
  });

  it("ramène une route trop détaillée à la limite, sans perdre ses bouts", () => {
    const line = Array.from({ length: 9001 }, (_, i): LngLat => [i, 0]);
    const kept = thin(line, 4000);
    expect(kept).toHaveLength(4000);
    expect([kept[0], kept.at(-1)]).toEqual([[0, 0], [9000, 0]]);
  });

  it.each([
    ["31.1701, -8.0823", [-8.0823, 31.1701]],
    ["31.1701,-8.0823", [-8.0823, 31.1701]],
    ["31,1701 ; -8,0823", [-8.0823, 31.1701]],
    ["31,1701 -8,0823", [-8.0823, 31.1701]],
    ["31.1701", null],
    ["Ouirgane", null],
    ["120, 5", null],
  ])("lit le point écrit « %s »", (raw, expected) => {
    expect(readPoint(raw)).toEqual(expected);
  });
});

describe("ce qu'un tracé couvre et coupe", () => {
  it("un cercle dessiné garde son rayon", () => {
    for (const p of circleRing(center, 1000)) expect(haversineKm(center, p)).toBeCloseTo(1, 2);
    const [w, s, e, n] = boundsOf(tracing({}));
    expect(w).toBeLessThan(e);
    expect(s).toBeLessThan(n);
  });

  it("dit qui est dedans, cercle ou contour", () => {
    expect(within(tracing({}), [-8.445, 31.063])).toBe(true);
    expect(within(tracing({}), [-8.47, 31.06])).toBe(false);
    const box = tracing({ radiusM: undefined, points: [[0, 0], [0, 1], [1, 1], [1, 0]] });
    expect(within(box, [0.5, 0.5])).toBe(true);
    expect(within(box, [1.5, 0.5])).toBe(false);
    expect(within(road, center)).toBe(false);
  });

  it("un barrage coupe la route sur laquelle il est, pas celle d'à côté", () => {
    expect(cuts(block([-8.42, 31.0605]), road.points as LngLat[])).toBe(true);
    expect(cuts(block([-8.42, 31.07]), road.points as LngLat[])).toBe(false);
  });

  it("une zone coupe une route qui la traverse, même sans point de passage dedans", () => {
    expect(cuts(tracing({ points: [[-8.41, 31.06]] }), road.points as LngLat[])).toBe(true);
    expect(cuts(tracing({ points: [[-8.41, 31.2]] }), road.points as LngLat[])).toBe(false);
    // Un losange que la route traverse exactement par deux sommets.
    const diamond = (lng: number) => tracing({ radiusM: undefined, points: [[lng - 0.01, 31.06], [lng, 31.07], [lng + 0.01, 31.06], [lng, 31.05]] });
    expect(cuts(diamond(-8.44), road.points as LngLat[])).toBe(true);
    expect(cuts(diamond(-8.3), road.points as LngLat[])).toBe(false);
  });

  it("ce qui arrête la population n'arrête pas les secours", () => {
    const forRescue = block([-8.42, 31.06], { rule: "rescue" });
    expect(obstaclesOf(road, [forRescue]).map((t) => t.id)).toEqual(["TRC-3"]);
    expect(obstaclesOf({ ...road, rule: "rescue" }, [forRescue])).toEqual([]);
    expect(obstaclesOf({ ...road, rule: "rescue" }, [block([-8.42, 31.06])])).toHaveLength(1);
  });

  it("un tracé levé ne coupe plus rien, et le barrage nomme les routes qu'il coupe", () => {
    const b = block([-8.42, 31.06]);
    expect(routesCutBy(b, [road, b]).map((t) => t.id)).toEqual(["TRC-2"]);
    expect(obstaclesOf(road, [{ ...b, state: "lifted" }])).toEqual([]);
    expect(routesCutBy({ ...b, state: "lifted" }, [road])).toEqual([]);
  });
});

describe("ranger les tracés", () => {
  it("en place, puis prévus, puis levés", () => {
    const list = [tracing({ id: "a", state: "lifted" }), tracing({ id: "b", state: "planned" }), tracing({ id: "c" })];
    expect(sortTracings(list).map((t) => t.id)).toEqual(["c", "b", "a"]);
    expect(standingOf({ tracings: list, drawsFor: [] }, "INC-1").map((t) => t.id)).toEqual(["c", "b"]);
    expect(standingOf(null, "INC-1")).toEqual([]);
  });

  it("par opération", () => {
    const list = [tracing({ id: "a", incidentId: "INC-2" }), tracing({ id: "b" }), tracing({ id: "c", incidentId: "INC-2", state: "planned" })];
    expect(byOperation(list).map((g) => [g.incidentId, g.tracings.length])).toEqual([["INC-2", 2], ["INC-1", 1]]);
  });
});
