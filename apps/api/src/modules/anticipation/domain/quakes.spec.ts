import { MIN_DEPTH_KM, aftershocks, intensities, intensityAt, reachOf, recentQuakes, strongestFelt, type Quake } from "@/modules/anticipation/domain/quakes";
import { kmBetween } from "@/modules/anticipation/domain/territory";

const NOW = new Date("2027-01-01T12:00:00Z");
const quake = (q: Partial<Quake> = {}): Quake => ({ id: "q", time: "2027-01-01T06:00:00Z", mag: 6.8, depth: 18, place: "MOROCCO", ll: [-8.39, 31.06], ...q });

describe("Séismes : ce qu'ils touchent, ce qui peut suivre", () => {
  it("retrouve les intensités publiées pour le séisme d'Al Haouz (8 septembre 2023, magnitude 6,8 à 19 km)", () => {
    // Ce que l'USGS a publié ville par ville (PAGER), en degrés : cinq sur sept sont retrouvés, les deux autres à un degré.
    const epicentre: [number, number] = [-8.407, 31.073];
    const published: [string, [number, number], number][] = [
      ["Marrakech", [-7.99, 31.63], 6],
      ["Taroudant", [-8.88, 30.47], 6],
      ["Ouarzazate", [-6.91, 30.92], 6],
      ["Agadir", [-9.6, 30.42], 5],
      ["Safi", [-9.24, 32.3], 5],
      ["Beni Mellal", [-6.35, 32.34], 5],
      ["Casablanca", [-7.59, 33.57], 4],
    ];
    const gaps = published.map(([, ll, degree]) => Math.round(intensityAt(6.8, 19, kmBetween(epicentre, ll))) - degree);
    expect(gaps).toEqual([0, 0, -1, 0, 0, -1, 0]);
    expect(intensityAt(6.8, 19, 0)).toBeCloseTo(7.4, 1);
  });

  it("les valeurs de l'équation publiée, écrites aussi sur le poste", () => {
    // Allen, Wald et Worden (2012), distance au foyer ; les mêmes nombres sont attendus par `lib/__tests__/quake.test.ts`.
    expect(intensityAt(6.8, 19, 74)).toBe(5.7);
    expect(intensityAt(5.8, 15, 0)).toBe(6.5);
    expect(intensityAt(7.9, 20, 300)).toBe(5.5);
    expect(intensityAt(5, 10, 50)).toBe(3.7);
  });

  it("l'intensité baisse avec la distance et avec la profondeur, et reste dans l'échelle", () => {
    expect(intensityAt(6, 10, 10)).toBeGreaterThan(intensityAt(6, 10, 100));
    expect(intensityAt(6, 8, 0)).toBeGreaterThan(intensityAt(6, 30, 0));
    expect(intensityAt(2, 10, 500)).toBe(1);
    expect(intensityAt(9.5, 0, 0)).toBeLessThanOrEqual(10);
  });

  it("un foyer annoncé en surface est compté à cinq kilomètres", () => {
    expect(MIN_DEPTH_KM).toBe(5);
    expect(intensityAt(4, 0, 0)).toBe(intensityAt(4, 5, 0));
    expect(intensityAt(4, Number.NaN, 0)).toBe(intensityAt(4, 5, 0));
    // Sans ce plancher, l'équation prolongée sous la magnitude 5 donnerait plus de VIII à un séisme de magnitude 4.
    expect(intensityAt(4, 0, 0)).toBeLessThan(6);
  });

  it("la portée est la distance où l'intensité est atteinte", () => {
    const km = reachOf(6.8, 19, 5.5);
    expect(km).toBeGreaterThan(60);
    expect(intensityAt(6.8, 19, km)).toBeCloseTo(5.5, 1);
    expect(reachOf(6.8, 19, 5.5)).toBeGreaterThan(reachOf(6.8, 60, 5.5));
    expect(reachOf(3, 10, 6)).toBe(0);
  });

  it("ne garde que les provinces où le séisme a pu être ressenti, la plus touchée d'abord", () => {
    const provinces = [
      { name: "Marrakech", region: "Marrakech-Safi", ll: [-7.99, 31.63] as [number, number] },
      { name: "Al Haouz", region: "Marrakech-Safi", ll: [-7.95, 31.36] as [number, number] },
      { name: "Aousserd", region: "Dakhla-Oued Ed-Dahab", ll: [-14.33, 22.55] as [number, number] },
    ];
    expect(intensities(quake(), provinces).map((p) => p.province)).toEqual(["Al Haouz", "Marrakech"]);
  });

  it("mesure une province sur sa distance exacte, comme le poste : Marrakech, à 72,5 km d'Al Haouz, lit 5,8", () => {
    const haouz = { mag: 6.8, depth: 19, ll: [-8.407, 31.073] as [number, number] };
    const [marrakech] = intensities(haouz, [{ name: "Marrakech", region: "Marrakech-Safi", ll: [-8.01, 31.63] }]);
    // Arrondie au kilomètre avant le calcul, la distance (73 km) donnerait 5,7 : le même séisme dirait deux intensités.
    expect(marrakech).toMatchObject({ km: 73, intensity: 5.8 });
  });

  it("les répliques : d'autant plus probables que le choc est fort et récent", () => {
    const fresh = aftershocks(quake(), NOW);
    expect(fresh.map((a) => a.mag)).toEqual([4, 5, 6, 6.8]);
    expect(fresh[0].week).toBeGreaterThan(fresh[1].week);
    expect(fresh[1].month).toBeGreaterThan(fresh[1].day);
    // Ordre de grandeur de la règle générale : une réplique aussi forte que le choc reste rare (5 à 10 % au plus).
    expect(fresh[3].week).toBeLessThan(0.1);
    const old = aftershocks(quake({ time: "2026-12-10T06:00:00Z" }), NOW);
    expect(old[1].week).toBeLessThan(fresh[1].week);
    for (const a of fresh) for (const p of [a.day, a.week, a.month]) expect(p >= 0 && p <= 1).toBe(true);
  });

  it("ne dit rien des répliques d'un séisme faible", () => {
    expect(aftershocks(quake({ mag: 3.2 }), NOW)).toEqual([]);
  });

  it("la vigilance ne retient que 72 heures, et jamais un séisme daté du futur", () => {
    const list = [quake({ id: "a" }), quake({ id: "b", time: "2026-12-28T11:00:00Z" }), quake({ id: "c", time: "2027-01-01T13:00:00Z" })];
    expect(recentQuakes(list, NOW).map((q) => q.id)).toEqual(["a"]);
    expect(strongestFelt({ ll: [-8, 31.6] }, [])).toBeNull();
  });
});
