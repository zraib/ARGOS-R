import { describe, expect, it } from "vitest";
import { HREF, simQuakeHref } from "@/lib/nav";
import { AL_HAOUZ_2023, FITTED_KM, MIN_DEPTH_KM, QUAKE_BOUNDS, degreeOf, intensityAt, kmBetween, rawIntensity, reachKm, roman, spreadAt } from "@/lib/quake/intensity";
import { bandOf, bandRing, computeQuake, destination, observedQuake, paramsOf, playedFor, replayable, resultOf, setupOf, shaken, tidy, type QuakeSite } from "@/lib/quake/result";

// L'équation d'Allen, Wald et Worden (2012) telle que la station l'emploie
// (ADR 0104). Les mêmes nombres sont attendus côté serveur
// (`anticipation/domain/quakes.spec.ts`) : la veille et la simulation disent la
// même intensité pour le même séisme.

describe("Intensité d'un séisme", () => {
  it("donne les mêmes nombres que le serveur", () => {
    expect(intensityAt(6.8, 19, 74)).toBe(5.7);
    expect(intensityAt(5.8, 15, 0)).toBe(6.5);
    expect(intensityAt(7.9, 20, 300)).toBe(5.5);
    expect(intensityAt(5, 10, 50)).toBe(3.7);
  });

  it("baisse avec la distance et avec la profondeur, monte avec la magnitude", () => {
    let last = Infinity;
    for (const km of [0, 5, 20, 49, 51, 100, 200, 300, 600]) {
      const i = rawIntensity(6.5, 15, km);
      expect(i).toBeLessThan(last);
      last = i;
    }
    expect(rawIntensity(6.5, 40, 0)).toBeLessThan(rawIntensity(6.5, 10, 0));
    expect(rawIntensity(7, 15, 50)).toBeGreaterThan(rawIntensity(6, 15, 50));
  });

  it("compte un foyer trop haut à la profondeur plancher", () => {
    expect(rawIntensity(6, 0, 10)).toBe(rawIntensity(6, MIN_DEPTH_KM, 10));
    expect(rawIntensity(6, Number.NaN, 10)).toBe(rawIntensity(6, MIN_DEPTH_KM, 10));
  });

  it("reste entre 1 et 10", () => {
    expect(intensityAt(3, 100, 1500)).toBe(1);
    expect(intensityAt(9.5, 5, 0)).toBeLessThanOrEqual(10);
  });

  it("ne dépasse pas le degré VIII dans les bornes du registre", () => {
    expect(degreeOf(rawIntensity(QUAKE_BOUNDS.magnitude[1], QUAKE_BOUNDS.depthKm[0], 0))).toBe(8);
  });

  it("retrouve le séisme d'Al Haouz à un degré près", () => {
    const { epicentre, magnitude, depthKm, published } = AL_HAOUZ_2023;
    const gaps = published.map((p) => degreeOf(rawIntensity(magnitude, depthKm, kmBetween(epicentre, p.ll))) - p.degree);
    // Marrakech, Taroudant, Ouarzazate, Agadir, Safi, Beni Mellal, Casablanca.
    expect(gaps).toEqual([0, 0, -1, 0, 0, -1, 0]);
    // Près de la faille, l'équation reste en dessous de ce qui a été observé (jusqu'à IX).
    expect(intensityAt(magnitude, depthKm, 0)).toBeCloseTo(7.4, 1);
  });

  it("mesure les distances comme le serveur : Marrakech est à 74 km de l'épicentre d'Al Haouz", () => {
    expect(Math.round(kmBetween(AL_HAOUZ_2023.epicentre, [-7.99, 31.63]))).toBe(74);
    expect(kmBetween([-8, 31], [-8, 31])).toBe(0);
  });

  it("dit jusqu'où une intensité est atteinte", () => {
    const km = reachKm(6.8, 19, 5.5);
    expect(rawIntensity(6.8, 19, km - 0.2)).toBeGreaterThanOrEqual(5.5);
    expect(rawIntensity(6.8, 19, km + 0.2)).toBeLessThan(5.5);
    expect(reachKm(5, 30, 7.5)).toBe(0);
    expect(reachKm(6.8, 19, 6.5)).toBeLessThan(reachKm(6.8, 19, 5.5));
  });

  it("dit l'écart attendu, plus large près du foyer", () => {
    expect(spreadAt(10, 0)).toBeGreaterThan(spreadAt(10, 200));
    expect(spreadAt(10, 2000)).toBeCloseTo(0.82, 2);
  });

  it("écrit un degré en chiffres romains", () => {
    expect([4, 6, 8, 9].map(roman)).toEqual(["IV", "VI", "VIII", "IX"]);
    expect(degreeOf(5.5)).toBe(6);
    expect(degreeOf(5.49)).toBe(5);
  });
});

const HAOUZ_SETUP = { magnitude: AL_HAOUZ_2023.magnitude, depthKm: AL_HAOUZ_2023.depthKm, night: true };
const SITES: QuakeSite[] = [
  ...AL_HAOUZ_2023.published.map((p) => ({ kind: "province" as const, id: p.town, name: p.town, ll: [p.ll[0], p.ll[1]] as [number, number] })),
  { kind: "province", id: "Oujda", name: "Oujda", ll: [-1.91, 34.68] },
  { kind: "hospital", id: "h:CHU Marrakech", name: "CHU Marrakech", ll: [-8.0, 31.66] },
  { kind: "hospital", id: "h:Hôpital de Safi", name: "Hôpital de Safi", ll: [-9.23, 32.29] },
  { kind: "unit", id: "u:Brigade", name: "Brigade", ll: [-8.3, 31.2] },
];

describe("Un séisme joué", () => {
  const run = computeQuake(AL_HAOUZ_2023.epicentre, HAOUZ_SETUP);

  it("range les zones du degré le plus fort au degré IV", () => {
    expect(run.peak).toBeCloseTo(7.4, 1);
    expect(run.bands.map((b) => b.degree)).toEqual([7, 6, 5, 4]);
    const radii = run.bands.map((b) => b.radiusKm);
    expect([...radii].sort((a, b) => a - b)).toEqual(radii);
    expect(bandOf(run, 8)).toBeNull();
    expect(run.spread).toBeGreaterThan(0.8);
  });

  it("arrête une zone à la distance où l'équation a été ajustée", () => {
    const big = computeQuake([-8, 31], { magnitude: 7.9, depthKm: 10, night: false });
    const felt = bandOf(big, 4)!;
    expect(felt.beyond).toBe(true);
    expect(felt.radiusKm).toBe(FITTED_KM);
    expect(bandOf(big, 8)!.beyond).toBe(false);
  });

  it("ne trace rien d'un séisme que l'on ne ressent pas", () => {
    expect(computeQuake([-8, 31], { magnitude: 5, depthKm: 200, night: false }).bands).toEqual([]);
  });

  it("pose le cercle d'une zone à la bonne distance, fermé", () => {
    const band = bandOf(run, 6)!;
    const ring = bandRing(run, band, 36);
    expect(ring).toHaveLength(37);
    expect(ring[36]).toEqual(ring[0]);
    for (const p of ring) expect(kmBetween(run.epicentre, p)).toBeCloseTo(band.radiusKm, 0);
    expect(kmBetween([-8, 31], destination([-8, 31], 90, 120))).toBeCloseTo(120, 0);
  });

  it("dit ce que le séisme secoue, du plus secoué au moins secoué", () => {
    const places = shaken(run, SITES);
    expect(places.map((p) => p.name)).not.toContain("Oujda");
    expect(places[0].name).toBe("Brigade");
    expect(places.find((p) => p.name === "Marrakech")).toMatchObject({ kind: "province", degree: 6 });
    const order = places.map((p) => p.intensity);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
  });

  it("lit à Marrakech la même intensité que la veille : 5,8 à 73 km", () => {
    const [marrakech] = shaken(run, [{ kind: "province", id: "Marrakech", name: "Marrakech", ll: [-8.01, 31.63] }]);
    expect(marrakech).toMatchObject({ km: 73, intensity: 5.8, degree: 6 });
  });

  it("garde au registre des chiffres nommés, les provinces, les hôpitaux de la zone des dégâts et les contours", () => {
    const result = resultOf(run, SITES);
    expect(result.model).toBe("allen-2012");
    // Sans les communes, la fiche ne dit rien de la population.
    expect(result.exposed).toBeNull();
    expect(result.figures.some((f) => f.unit === "people")).toBe(false);
    const figure = (key: string) => result.figures.find((f) => f.key === key);
    expect(figure("intensity_max")).toEqual({ key: "intensity_max", value: run.peak, unit: "ems" });
    expect(figure("radius_vi")?.unit).toBe("km");
    expect(figure("radius_vii")?.value).toBe(Math.round(bandOf(run, 7)!.radiusKm));
    expect(figure("radius_viii")).toBeUndefined();
    expect(figure("provinces_felt")?.value).toBe(7);
    expect(figure("provinces_damage")?.value).toBe(2);
    // Les hôpitaux se lisent dans la liste, que le serveur filtre pour chaque compte : aucun total n'est gardé.
    expect(figure("hospitals_damage")).toBeUndefined();
    expect(result.reached.filter((r) => r.kind === "hospital").map((r) => r.name)).toEqual(["CHU Marrakech"]);
    expect(result.reached.every((r) => r.minutes === null && r.unit === "ems")).toBe(true);
    expect(result.reached.some((r) => r.kind !== "province" && r.kind !== "hospital")).toBe(false);
    expect(result.zones.map((z) => z.key)).toEqual(["intensity_7", "intensity_6", "intensity_5"]);
    expect(result.zones.every((z) => z.ring.length === 65)).toBe(true);
  });

  it("tient dans les limites du registre pour le plus fort des séismes", () => {
    const many: QuakeSite[] = Array.from({ length: 200 }, (_, i) => ({ kind: i % 2 ? "province" : "hospital", id: `s${i}`, name: `Lieu ${i}`, ll: [-8 + (i % 20) * 0.05, 31 + Math.floor(i / 20) * 0.05] }));
    const result = resultOf(computeQuake([-8, 31], { magnitude: 7.9, depthKm: 5, night: false }), many);
    expect(result.reached.length).toBeLessThanOrEqual(80);
    expect(result.figures.length).toBeLessThanOrEqual(16);
    expect(result.zones.length).toBeLessThanOrEqual(8);
    expect(result.zones.every((z) => z.ring.length <= 200)).toBe(true);
  });
});

describe("L'hypothèse d'un séisme", () => {
  it("ramène des réglages posés à la main dans les bornes du registre", () => {
    expect(tidy({ magnitude: 9.26, depthKm: 0.4, night: false })).toEqual({ magnitude: 7.9, depthKm: 5, night: false });
    expect(tidy({ magnitude: 6.04, depthKm: 12.6, night: true })).toEqual({ magnitude: 6, depthKm: 13, night: true });
  });

  it("va de la fiche aux réglages et retour", () => {
    const current = { magnitude: 6.5, depthKm: 15, night: false };
    expect(setupOf({ magnitude: 7.1, depthKm: 22, night: true }, current)).toEqual({ magnitude: 7.1, depthKm: 22, night: true });
    expect(setupOf({ magnitude: 7.1 }, current)).toEqual({ magnitude: 7.1, depthKm: 15, night: false });
    expect(paramsOf({ magnitude: 7.1, depthKm: 22, night: false })).toEqual({ magnitude: 7.1, depthKm: 22 });
    expect(paramsOf({ magnitude: 7.1, depthKm: 22, night: true })).toEqual({ magnitude: 7.1, depthKm: 22, night: true });
  });

  it("rejoue le séisme suivi que l'adresse décrit, et refuse ce que l'équation ne sait pas lire", () => {
    const href = simQuakeHref({ ll: [-8.407, 31.073], mag: 6.8, depth: 19 });
    expect(href).toBe(`${HREF.simQuake}?ll=-8.407,31.073&m=6.8&h=19`);
    const query = new URLSearchParams(href.split("?")[1]);
    expect(observedQuake(query.get("ll"), query.get("m"), query.get("h"))).toEqual({ epicentre: [-8.407, 31.073], setup: { magnitude: 6.8, depthKm: 19, night: false } });
    // Un foyer annoncé en surface est compté au plancher, comme dans la veille.
    expect(observedQuake("-4,35", "5.3", "2")?.setup.depthKm).toBe(5);
    // Hors des bornes, la magnitude n'est pas ramenée dedans : ce ne serait plus le même séisme.
    expect(observedQuake("-4,35", "4.9", "10")).toBeNull();
    expect(observedQuake("-4,35", "8.4", "10")).toBeNull();
    expect(observedQuake(null, null, null)).toBeNull();
    expect(observedQuake("-4", "6", "10")).toBeNull();
    expect(observedQuake("-4,135", "6", "10")).toBeNull();
    expect(observedQuake("-4,35", "six", "10")).toBeNull();
    expect(observedQuake("-4,35", "6", null)).toBeNull();
    expect([4.9, 5, 7.9, 8].map(replayable)).toEqual([false, true, true, false]);
  });

  it("n'attribue un résultat qu'à la fiche dont il a joué l'hypothèse et l'épicentre", () => {
    const run = computeQuake([-8.407, 31.073], HAOUZ_SETUP);
    const sheet = { params: paramsOf(HAOUZ_SETUP), place: { ll: [-8.407, 31.073] } };
    expect(playedFor(run, sheet)).toBe(true);
    expect(playedFor(run, { ...sheet, params: { ...sheet.params, magnitude: 6.9 } })).toBe(false);
    expect(playedFor(run, { ...sheet, params: { magnitude: 6.8, depthKm: 19 } })).toBe(false);
    expect(playedFor(run, { ...sheet, place: { ll: [-8.5, 31.073] } })).toBe(false);
  });
});
