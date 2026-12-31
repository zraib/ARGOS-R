// ============================================================================
// IRIS — ce qui barre une route (domaine pur, ADR 0073)
// ============================================================================
import { cuts, roadOf, stopsConvoy, stretchOf } from "@/modules/tracings/domain/roads";
import type { LngLat, Tracing } from "@/modules/tracings/domain/tracings";

/** Une route plein est, de -8,0 à -7,6. */
const ROAD: LngLat[] = [[-8, 31], [-7.9, 31], [-7.8, 31], [-7.7, 31], [-7.6, 31]];
const bar = (over: Partial<Tracing>): Tracing => ({ id: "TRC-9", incidentId: "INC-1", kind: "roadblock", rule: "closed", name: "Pont", points: [[-7.75, 31]], state: "active", desk: "pct", steps: [], ...over });

describe("la route d'un convoi", () => {
  it("suit la route calculée, sinon les points reliés ; un barrage n'est pas une route", () => {
    expect(roadOf({ kind: "route", points: [ROAD[0], ROAD[4]], line: ROAD })).toEqual(ROAD);
    expect(roadOf({ kind: "route", points: [ROAD[0], ROAD[4]] })).toEqual([ROAD[0], ROAD[4]]);
    expect(roadOf(bar({}))).toEqual([]);
  });

  it("le convoi rejoint l'itinéraire au plus près de son départ et le quitte au plus près de sa destination", () => {
    // Il vient de loin au nord-ouest, et s'arrête entre deux points de la route.
    expect(stretchOf(ROAD, [-9, 34], [-7.75, 31.01])).toEqual([[-8, 31], [-7.9, 31], [-7.8, 31], [expect.closeTo(-7.75, 3), 31]]);
    // Dans l'autre sens, la route se lit à l'envers.
    expect(stretchOf(ROAD, [-7.6, 31], [-8, 31])).toEqual([...ROAD].reverse());
    // Arrivé au bout, il ne lui en reste rien.
    expect(stretchOf(ROAD, [-7.6, 31], [-7.5, 31])).toEqual([]);
  });

  it("un barrage est sur la route à moins de 150 m ; une zone, dès qu'elle la touche", () => {
    expect(cuts(bar({ points: [[-7.75, 31.001]] }), ROAD)).toBe(true);
    expect(cuts(bar({ points: [[-7.75, 31.003]] }), ROAD)).toBe(false);
    expect(cuts(bar({ kind: "perimeter", points: [[-7.75, 31.02]], radiusM: 2500 }), ROAD)).toBe(true);
    expect(cuts(bar({ kind: "perimeter", points: [[-7.75, 31.02]], radiusM: 2000 }), ROAD)).toBe(false);
    // Un contour étroit, sans aucun point de la route dedans, la coupe quand même.
    expect(cuts(bar({ kind: "perimeter", points: [[-7.76, 30.9], [-7.74, 30.9], [-7.74, 31.1], [-7.76, 31.1]] }), ROAD)).toBe(true);
  });

  it("un convoi passe là où les secours passent ; un tracé levé n'arrête personne", () => {
    expect(stopsConvoy(bar({}), ROAD)).toBe(true);
    expect(stopsConvoy(bar({ rule: "rescue" }), ROAD)).toBe(false);
    expect(stopsConvoy(bar({ state: "lifted" }), ROAD)).toBe(false);
    expect(stopsConvoy(bar({ kind: "perimeter", rule: "evacuate", radiusM: 5000 }), ROAD)).toBe(false);
    expect(stopsConvoy(bar({ kind: "perimeter", rule: "forbidden", radiusM: 5000 }), ROAD)).toBe(true);
    // Ce qu'il a dépassé ne le regarde plus.
    expect(stopsConvoy(bar({}), stretchOf(ROAD, [-7.7, 31], [-7.6, 31]))).toBe(false);
  });
});
