import { describe, expect, it } from "vitest";
import { footprintFeatures, footprintOf, zoneColor } from "@/lib/scenario-footprint";
import { NRBC_LEVEL_COLOR, SEED_COLOR } from "@/lib/map/palette";
import { degreeColor } from "@/lib/quake/palette";
import type { ScenarioZone } from "@/lib/scenarios";

// ============================================================================
// L'emprise d'un résultat, telle que la fiche d'un scénario la dessine
// (ADR 0111) : les contours du registre, rangés et colorés, sans rien calculer.
// ============================================================================

/** Un carré de `half` degrés de demi-côté autour de [lng, lat], fermé. */
const square = (lng: number, lat: number, half: number): [number, number][] => [
  [lng - half, lat - half],
  [lng + half, lat - half],
  [lng + half, lat + half],
  [lng - half, lat + half],
  [lng - half, lat - half],
];

describe("zoneColor", () => {
  it("donne à un contour la couleur que son simulateur lui donne sur la carte", () => {
    expect(zoneColor("danger")).toBe(NRBC_LEVEL_COLOR.danger);
    expect(zoneColor("protection")).toBe(NRBC_LEVEL_COLOR.protection);
    expect(zoneColor("vigilance")).toBe(NRBC_LEVEL_COLOR.vigilance);
    expect(zoneColor("flooded")).toBe(SEED_COLOR.flood);
    expect(zoneColor("burnt")).toBe(SEED_COLOR.fire);
    expect(zoneColor("intensity_7")).toBe(degreeColor(7));
    expect(zoneColor("intensity_5")).not.toBe(zoneColor("intensity_7"));
  });

  it("garde une teinte neutre pour une clé qu'elle ne connaît pas", () => {
    expect(zoneColor("autre")).toBe(zoneColor("encore_autre"));
    expect(Object.values(NRBC_LEVEL_COLOR)).not.toContain(zoneColor("autre"));
  });
});

describe("footprintOf", () => {
  const place: [number, number] = [-8.4, 31.07];

  it("ne dessine rien quand le résultat n'a laissé aucun contour", () => {
    expect(footprintOf([], place)).toBeNull();
  });

  it("range les contours du plus étendu au plus serré : le plus petit se dessine par-dessus", () => {
    const zones: ScenarioZone[] = [
      { key: "intensity_7", ring: square(-8.4, 31.07, 0.2) },
      { key: "intensity_5", ring: square(-8.4, 31.07, 1.5) },
      { key: "intensity_6", ring: square(-8.4, 31.07, 0.7) },
    ];
    const fp = footprintOf(zones, place)!;
    expect(fp.zones.map((z) => z.key)).toEqual(["intensity_5", "intensity_6", "intensity_7"]);
    expect(footprintFeatures(fp).features.map((f) => f.properties?.key)).toEqual(["intensity_5", "intensity_6", "intensity_7"]);
  });

  it("cadre tous les contours, et le lieu du scénario même s'il est hors d'eux", () => {
    // Un panache part de sa source : le lieu est au bord de la zone, parfois dehors.
    const fp = footprintOf([{ key: "protection", ring: square(-7.2, 33.8, 0.1) }], [-7.5, 33.6])!;
    expect(fp.bounds[0][0]).toBeCloseTo(-7.5);
    expect(fp.bounds[0][1]).toBeCloseTo(33.6);
    expect(fp.bounds[1][0]).toBeCloseTo(-7.1);
    expect(fp.bounds[1][1]).toBeCloseTo(33.9);
  });

  it("écarte un anneau qui n'est pas un contour sans faire tomber les autres", () => {
    const zones: ScenarioZone[] = [
      { key: "flooded", ring: square(-8.1, 31.3, 0.05), km2: 23.8 },
      { key: "danger", ring: [[-8.1, 31.3], [-8.0, 31.3], [-8.1, 31.3]] },
      { key: "burnt", ring: [[-8.1, 31.3], [Number.NaN, 31.3], [-8.0, 31.4], [-8.1, 31.3]] },
    ];
    const fp = footprintOf(zones, [-8.1, 31.3])!;
    expect(fp.zones).toHaveLength(1);
    expect(fp.zones[0]).toMatchObject({ key: "flooded", km2: 23.8, color: SEED_COLOR.flood });
    expect(footprintOf(zones.slice(1), [-8.1, 31.3])).toBeNull();
  });

  it("rend des polygones fermés que la carte sait dessiner", () => {
    const fp = footprintOf([{ key: "flooded", ring: square(-8.1, 31.3, 0.05) }], [-8.1, 31.3])!;
    const [f] = footprintFeatures(fp).features;
    expect(f.geometry.type).toBe("Polygon");
    const ring = (f.geometry as GeoJSON.Polygon).coordinates[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(f.properties).toEqual({ key: "flooded", color: SEED_COLOR.flood });
  });
});
