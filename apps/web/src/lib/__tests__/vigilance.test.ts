import { describe, expect, it } from "vitest";
import { bordersPath, cellPath, cellsOf } from "@/lib/anticipation/cells";
import { coverLinks, dayDate, exposure, headline, levelAt, provinceLevel, regionsFrom, triggeredPlans, unreadHazards, type HazardOutlook, type ProvinceOutlook, type RegionWatch, type WatchView } from "@/lib/anticipation/vigilance";

const DAYS = ["2027-01-01", "2027-01-02"];
const hazard = (h: HazardOutlook["hazard"], days: HazardOutlook["days"], date?: string): HazardOutlook => ({
  hazard: h,
  days,
  level: levelAt(days, null),
  peak: date ? { date, from: date, province: "Chefchaouen", measure: "rain", value: 74 } : null,
});
const region = (name: string, hazards: HazardOutlook[], cover?: RegionWatch["cover"]): RegionWatch => {
  const days = DAYS.map((_, i) => levelAt(hazards.map((h) => h.days[i]), null));
  return { region: name, population: 1, level: levelAt(days, null), days, hazards, means: {}, ...(cover ? { cover } : {}) };
};
const plan = (id: string, triggered: boolean) => ({ id, name: id, triggered });

const nord = region("Nord", [hazard("rain", [2, 3], "2027-01-02"), hazard("flood", [null, null]), hazard("wind", [3, 1], "2027-01-01")], [
  { hazard: "rain", plans: [plan("PLN-1", true), plan("PLN-2", false)] },
  { hazard: "wind", plans: [] },
]);
const sud = region("Sud", [hazard("rain", [1, 1]), hazard("heat", [2, 2], "2027-01-01")], [{ hazard: "heat", plans: [plan("PLN-3", false)] }]);

describe("lire le tableau de vigilance", () => {
  it("le plus haut niveau connu ; une donnée absente n'est pas du vert", () => {
    expect(levelAt([1, null, 3], null)).toBe(3);
    expect(levelAt([1, null, 3], 1)).toBeNull();
    expect(levelAt([null, null], null)).toBeNull();
  });

  it("une province sans alerte est verte là où la région a une donnée, inconnue sinon", () => {
    const p: ProvinceOutlook = { province: "Tétouan", region: "Nord", ll: [-5.37, 35.57], days: [2, 1], alerts: [{ hazard: "rain", days: [2, 1] }] };
    expect(provinceLevel(p, nord, null, 0)).toBe(2);
    expect(provinceLevel(p, nord, "rain", 0)).toBe(2);
    expect(provinceLevel(p, nord, "wind", 0)).toBe(1);
    expect(provinceLevel(p, nord, "flood", 0)).toBeNull();
  });

  it("compte les régions par niveau, jour par jour", () => {
    const view = { days: DAYS, regions: [nord, sud] } as unknown as WatchView;
    expect(exposure(view)).toEqual([
      { day: DAYS[0], counts: { 2: 1, 3: 1, 4: 0 } },
      { day: DAYS[1], counts: { 2: 1, 3: 1, 4: 0 } },
    ]);
    expect(regionsFrom([nord, sud], 3)).toEqual([nord]);
  });

  it("met en tête l'aléa le plus grave et le plus proche de la première région", () => {
    expect(headline([nord, sud])).toMatchObject({ region: { region: "Nord" }, hazard: { hazard: "wind" } });
    expect(headline([region("Calme", [hazard("rain", [1, 1])])])).toBeNull();
    expect(headline([])).toBeNull();
  });

  it("dit ce que les plans couvrent ; rien à un compte qui ne les lit pas", () => {
    expect(coverLinks([nord, sud])).toEqual([
      { from: "rain", to: "triggered", value: 1 },
      { from: "wind", to: "none", value: 1 },
      { from: "heat", to: "active", value: 1 },
    ]);
    expect(triggeredPlans([nord, nord, sud])).toEqual(["PLN-1"]);
    expect(coverLinks([region("X", [hazard("rain", [3, 3], DAYS[0])])])).toBeNull();
  });

  it("un jour du tableau reste le même jour sur le poste", () => {
    expect(dayDate("2027-01-01").getDate()).toBe(1);
  });
});

describe("le découpage du pays", () => {
  const four = [
    { key: "a", x: 25, y: 25 },
    { key: "b", x: 75, y: 25 },
    { key: "c", x: 25, y: 75 },
    { key: "d", x: 75, y: 75 },
  ];
  const area = (path: string) => {
    const pts = path.slice(1, -1).split("L").map((p) => p.split(",").map(Number));
    return Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0)) / 2;
  };

  it("rend à chaque point la zone dont il est le plus proche, sans trou ni recouvrement", () => {
    const cells = cellsOf(four, 100, 100);
    for (const c of cells) expect(area(cellPath(c))).toBeCloseTo(2500, 0);
  });

  it("ne trace que les frontières entre groupes différents", () => {
    const cells = cellsOf(four, 100, 100);
    const west = (k: string) => (k === "a" || k === "c" ? "ouest" : "est");
    // La verticale du milieu, en deux morceaux.
    expect(bordersPath(cells, west).match(/M/g)).toHaveLength(2);
    expect(bordersPath(cells, () => "un seul")).toBe("");
  });
});

describe("unreadHazards : inconnu n'est pas vert", () => {
  const region = (rain: 1 | 2 | null): RegionWatch =>
    ({ region: "L'Oriental", level: rain, days: [rain], hazards: [{ hazard: "rain", level: rain, days: [rain] }], means: {} }) as unknown as RegionWatch;

  it("nomme les aléas dont aucune région n'a de donnée", () => {
    expect(unreadHazards([region(1), region(null)])).not.toContain("rain");
    expect(unreadHazards([region(1)])).toContain("quake");
    expect(unreadHazards([region(null)])).toHaveLength(7);
  });
});
