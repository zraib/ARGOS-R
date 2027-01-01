import { describe, expect, it } from "vitest";
import { EXPOSED_FROM, exposedFrom, exposedToDamage, exposureOf, type Settlement } from "@/lib/quake/exposure";
import { AL_HAOUZ_2023, BATH_GAP, FITTED_KM, QUAKE_BOUNDS, kmBetween, largestAftershock, rawIntensity, spreadAt, strongIntensity } from "@/lib/quake/intensity";
import { ANCHOR_DEGREE, KNOWN_QUAKES, anchorsOf, knownOf } from "@/lib/quake/known";
import { aftershockOf, computeQuake, estimate, resultOf } from "@/lib/quake/result";

// La population qu'un séisme expose (ADR 0106) : les habitants de chaque
// commune, comptés au degré que l'équation donne à son centre.

const town = (v: string, ll: [number, number], pop: number, province = "Al Haouz", region = "Marrakech-Safi"): Settlement => ({ v, province, region, ll, pop });
// Des communes du recensement de 2024, autour de l'épicentre d'Al Haouz et au loin.
const TOWNS: Settlement[] = [
  town("Talat N'Yaaqoub", [-8.36, 30.98], 6_727),
  town("Amizmiz", [-8.24, 31.22], 17_133),
  town("Tahannaout", [-7.95, 31.36], 18_614),
  town("Marrakech", [-8.01, 31.63], 1_002_697, "Marrakech"),
  town("Taroudant", [-8.88, 30.47], 83_496, "Taroudant", "Souss-Massa"),
  town("Agadir", [-9.6, 30.42], 504_768, "Agadir Ida-Outanane", "Souss-Massa"),
  town("Casablanca", [-7.59, 33.57], 3_215_935, "Casablanca", "Casablanca-Settat"),
  town("Oujda", [-1.91, 34.68], 506_274, "Oujda-Angad", "L'Oriental"),
];
const HAOUZ = computeQuake(AL_HAOUZ_2023.epicentre, { magnitude: AL_HAOUZ_2023.magnitude, depthKm: AL_HAOUZ_2023.depthKm, night: true });

describe("La secousse forte", () => {
  it("est la médiane plus un écart type, partout", () => {
    for (const km of [0, 20, 74, 250]) expect(strongIntensity(6.8, 19, km)).toBeCloseTo(rawIntensity(6.8, 19, km) + spreadAt(19, km), 10);
    expect(strongIntensity(6.8, 19, 0) - rawIntensity(6.8, 19, 0)).toBeGreaterThan(1);
    expect(strongIntensity(6.8, 19, 250) - rawIntensity(6.8, 19, 250)).toBeLessThan(0.9);
  });

  it("baisse avec la distance, comme la médiane", () => {
    let last = Infinity;
    for (let km = 0; km <= FITTED_KM; km += 5) {
      const now = strongIntensity(7.2, 12, km);
      expect(now).toBeLessThan(last);
      last = now;
    }
  });
});

describe("La population exposée", () => {
  const exposure = exposureOf(HAOUZ, TOWNS);

  it("compte les habitants au degré et au-dessus, du degré V au plus fort", () => {
    expect(exposure.rows.map((r) => r.degree)).toEqual([5, 6, 7, 8]);
    // Talat N'Yaaqoub et Amizmiz sont au degré VII ; Tahannaout, Marrakech et Taroudant au degré VI ; Agadir au degré V.
    expect(exposedFrom(exposure, 7).people).toBe(6_727 + 17_133);
    expect(exposedFrom(exposure, 6).people).toBe(6_727 + 17_133 + 18_614 + 1_002_697 + 83_496);
    expect(exposedFrom(exposure, 5).people).toBe(exposedFrom(exposure, 6).people + 504_768);
    expect(exposedToDamage(exposure)).toBe(exposedFrom(exposure, 6).people);
    // La médiane n'atteint pas le degré VIII : la ligne n'existe que par la secousse forte.
    expect(exposedFrom(exposure, 8)).toEqual({ degree: 8, people: 0, strong: 6_727 + 17_133 });
  });

  it("ne baisse jamais quand on descend d'un degré, ni quand la secousse est forte", () => {
    for (let i = 1; i < exposure.rows.length; i++) {
      expect(exposure.rows[i - 1].people).toBeGreaterThanOrEqual(exposure.rows[i].people);
      expect(exposure.rows[i - 1].strong).toBeGreaterThanOrEqual(exposure.rows[i].strong);
    }
    for (const r of exposure.rows) expect(r.strong).toBeGreaterThanOrEqual(r.people);
  });

  it("ne compte pas une commune au-delà de la distance où l'équation est ajustée", () => {
    expect(kmBetween(HAOUZ.epicentre, [-1.91, 34.68])).toBeGreaterThan(FITTED_KM);
    expect(exposure.read).toBe(TOWNS.filter((t) => t.v !== "Oujda").reduce((n, t) => n + t.pop, 0));
    expect(exposure.communes.some((c) => c.name === "Oujda")).toBe(false);
  });

  it("range les communes de la plus secouée à la moins secouée, la plus peuplée d'abord à degré égal", () => {
    expect(exposure.communes.map((c) => c.name)).toEqual(["Amizmiz", "Talat N'Yaaqoub", "Marrakech", "Taroudant", "Tahannaout", "Agadir", "Casablanca"].filter((n) => exposure.communes.some((c) => c.name === n)));
    expect(exposure.communes.every((c) => c.degree >= EXPOSED_FROM)).toBe(true);
    expect(exposure.communes[0]).toMatchObject({ id: "c:Amizmiz", degree: 7, pop: 17_133, province: "Al Haouz" });
  });

  it("ne lit rien d'une commune sans habitants connus, et rien sans commune", () => {
    expect(exposureOf(HAOUZ, [town("Inconnue", [-8.4, 31.07], 0)])).toEqual({ rows: [], communes: [], read: 0 });
    expect(exposureOf(HAOUZ, [])).toEqual({ rows: [], communes: [], read: 0 });
    expect(exposedFrom(exposureOf(HAOUZ, []), 6)).toEqual({ degree: 6, people: 0, strong: 0 });
  });

  it("s'enregistre sur la fiche : habitants par degré, communes de la zone des dégâts, réplique attendue", () => {
    const result = resultOf(HAOUZ, [], exposure);
    const figure = (key: string) => result.figures.find((f) => f.key === key);
    // Trois chiffres significatifs : 1 128 667 habitants s'écrivent 1 130 000.
    expect(exposedFrom(exposure, 6).people).toBe(1_128_667);
    expect(result.exposed).toBe(1_130_000);
    // La zone des dégâts est la population exposée de la fiche : elle ne se redit pas parmi les chiffres.
    expect(figure("pop_vi")).toBeUndefined();
    expect(figure("pop_vii")).toEqual({ key: "pop_vii", value: 23_900, unit: "people" });
    expect(figure("pop_viii")).toBeUndefined();
    expect(figure("pop_vi_high")?.value).toBe(estimate(exposedFrom(exposure, 6).strong));
    expect(figure("pop_vii_high")?.value).toBe(estimate(exposedFrom(exposure, 7).strong));
    expect(figure("pop_viii_high")?.value).toBe(23_900);
    expect(estimate(0)).toBe(0);
    expect(estimate(208_706)).toBe(209_000);
    expect(estimate(986)).toBe(986);
    expect(figure("aftershock")).toEqual({ key: "aftershock", value: 5.6, unit: "" });
    const towns = result.reached.filter((r) => r.kind === "city");
    expect(towns.map((r) => r.id)).toEqual(["c:Amizmiz", "c:Talat N'Yaaqoub", "c:Marrakech", "c:Taroudant", "c:Tahannaout"]);
    expect(towns.every((r) => r.unit === "ems" && r.minutes === null)).toBe(true);
    expect(result.figures.length).toBeLessThanOrEqual(16);
  });

  it("tient dans les limites du registre quand tout le pays est secoué", () => {
    const many: Settlement[] = Array.from({ length: 400 }, (_, i) => town(`Commune ${i}`, [-8 + (i % 20) * 0.04, 31 + Math.floor(i / 20) * 0.04], 1_000 + i));
    const sites = Array.from({ length: 200 }, (_, i) => ({ kind: i % 2 ? ("province" as const) : ("hospital" as const), id: `s${i}`, name: `Lieu ${i}`, ll: [-8 + (i % 20) * 0.05, 31 + Math.floor(i / 20) * 0.05] as [number, number] }));
    const run = computeQuake([-8, 31], { magnitude: 7.9, depthKm: 5, night: false });
    const result = resultOf(run, sites, exposureOf(run, many));
    expect(result.reached.length).toBeLessThanOrEqual(80);
    expect(result.figures.length).toBeLessThanOrEqual(16);
  });
});

describe("La plus forte réplique attendue", () => {
  it("est à 1,2 sous le choc principal (loi de Båth)", () => {
    expect(BATH_GAP).toBe(1.2);
    expect(largestAftershock(6.8)).toBe(5.6);
    expect(largestAftershock(7.9)).toBe(6.7);
  });

  it("dit jusqu'où elle secouerait encore au degré des dégâts", () => {
    const after = aftershockOf(HAOUZ);
    expect(after.magnitude).toBe(5.6);
    expect(after.peak).toBeGreaterThanOrEqual(5.5);
    expect(after.damageKm).toBeGreaterThan(0);
    expect(after.damageKm).toBeLessThan(HAOUZ.bands.find((b) => b.degree === 6)!.radiusKm);
  });

  it("ne donne que sa magnitude quand l'équation ne sait pas la lire", () => {
    const small = aftershockOf(computeQuake([-8, 31], { magnitude: 5.5, depthKm: 10, night: false }));
    expect(small.magnitude).toBe(4.3);
    expect(small.magnitude).toBeLessThan(QUAKE_BOUNDS.magnitude[0]);
    expect(small).toMatchObject({ peak: null, damageKm: 0 });
  });
});

describe("Les séismes connus", () => {
  it("sont dans les bornes de l'équation, avec leur bilan publié", () => {
    expect(KNOWN_QUAKES.map((k) => k.key)).toEqual(["haouz2023", "hoceima2004"]);
    for (const k of KNOWN_QUAKES) {
      expect(k.setup.magnitude).toBeGreaterThanOrEqual(QUAKE_BOUNDS.magnitude[0]);
      expect(k.setup.magnitude).toBeLessThanOrEqual(QUAKE_BOUNDS.magnitude[1]);
      expect(k.setup.depthKm).toBeGreaterThanOrEqual(QUAKE_BOUNDS.depthKm[0]);
      expect(k.dead).toBeGreaterThan(0);
      expect(k.injured).toBeGreaterThan(0);
    }
    expect(KNOWN_QUAKES[0]).toMatchObject({ dead: 2960, injured: 5674, displaced: null });
    expect(KNOWN_QUAKES[1]).toMatchObject({ dead: 631, injured: 926, displaced: 15230 });
  });

  it("se reconnaissent quand on les rejoue, de jour comme de nuit", () => {
    expect(knownOf(HAOUZ)?.key).toBe("haouz2023");
    expect(knownOf(computeQuake(AL_HAOUZ_2023.epicentre, { magnitude: 6.8, depthKm: 19, night: false }))?.key).toBe("haouz2023");
    expect(knownOf(computeQuake(AL_HAOUZ_2023.epicentre, { magnitude: 6.7, depthKm: 19, night: true }))).toBeNull();
    expect(knownOf(computeQuake([-8.3, 31.073], { magnitude: 6.8, depthKm: 19, night: true }))).toBeNull();
  });

  it("servent de repère : leurs habitants au degré VII et plus, comptés comme le calcul en cours", () => {
    const anchors = anchorsOf(TOWNS);
    expect(ANCHOR_DEGREE).toBe(7);
    expect(anchors.map((a) => a.quake.key)).toEqual(["haouz2023", "hoceima2004"]);
    expect(anchors[0]).toMatchObject({ people: 23_860 });
    expect(anchors[0].strong).toBeGreaterThan(anchors[0].people);
    // Aucune de ces communes n'est près d'Al Hoceïma.
    expect(anchors[1]).toMatchObject({ people: 0, strong: 0 });
  });
});
