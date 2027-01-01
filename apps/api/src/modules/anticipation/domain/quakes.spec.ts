import { aftershocks, intensities, intensityAt, reachOf, recentQuakes, strongestFelt, type Quake } from "@/modules/anticipation/domain/quakes";

const NOW = new Date("2027-01-01T12:00:00Z");
const quake = (q: Partial<Quake> = {}): Quake => ({ id: "q", time: "2027-01-01T06:00:00Z", mag: 6.8, depth: 18, place: "MOROCCO", ll: [-8.39, 31.06], ...q });

describe("Séismes : ce qu'ils touchent, ce qui peut suivre", () => {
  it("retrouve les intensités observées lors du séisme d'Al Haouz (8 septembre 2023, magnitude 6,8)", () => {
    // Observé : VIII à IX à l'épicentre, VI à VII à Marrakech, à une septantaine de kilomètres.
    expect(intensityAt(6.8, 0)).toBeCloseTo(8.1, 1);
    expect(intensityAt(6.8, 72)).toBeCloseTo(6.7, 1);
  });

  it("l'intensité baisse avec la distance et reste dans l'échelle", () => {
    expect(intensityAt(6, 10)).toBeGreaterThan(intensityAt(6, 100));
    expect(intensityAt(2, 500)).toBe(1);
    expect(intensityAt(9.5, 0)).toBe(10);
  });

  it("la portée est la distance où l'intensité est atteinte", () => {
    const km = reachOf(6.8, 6);
    expect(intensityAt(6.8, km)).toBeCloseTo(6, 1);
    expect(reachOf(3, 6)).toBe(0);
  });

  it("ne garde que les provinces où le séisme a pu être ressenti, la plus touchée d'abord", () => {
    const provinces = [
      { name: "Marrakech", region: "Marrakech-Safi", ll: [-7.99, 31.63] as [number, number] },
      { name: "Al Haouz", region: "Marrakech-Safi", ll: [-7.95, 31.36] as [number, number] },
      { name: "Aousserd", region: "Dakhla-Oued Ed-Dahab", ll: [-14.33, 22.55] as [number, number] },
    ];
    expect(intensities(quake(), provinces).map((p) => p.province)).toEqual(["Al Haouz", "Marrakech"]);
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
