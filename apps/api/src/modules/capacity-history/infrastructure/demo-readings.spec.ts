import { thinReadings, type ReadingSeries } from "@/modules/capacity-history/domain/readings";
import { demoReadings } from "@/modules/capacity-history/infrastructure/demo-readings";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const CURRENT: ReadingSeries = {
  beds: { total: 20_000, used: 15_000 },
  icu: { total: 900, used: 700 },
  field: { total: 220, used: 162 },
  shelters: { total: 2_900, used: 2_100 },
  morgues: { total: 260, used: 5 },
  units: { ready: 900, standby: 400, deployed: 700 },
  people: { available: 30, deployed: 20, rest: 15, unavailable: 7 },
  vehicles: { available: 18, engaged: 12, maintenance: 6, out_of_service: 4 },
};
const EVENT = "2026-06-15T06:42:00.000Z";
const total = (o: object) => Object.values(o).reduce((n: number, v) => n + (v as number), 0);

describe("Relevés de démonstration", () => {
  const list = demoReadings(CURRENT, EVENT, NOW);
  const last = list[list.length - 1];

  it("couvre une semaine, dans l'ordre, sans dépasser le présent, à la cadence de la station", () => {
    expect(list[0].at).toBe("2026-06-08T12:00:00.000Z");
    expect(list.every((r, i) => i === 0 || r.at > list[i - 1].at)).toBe(true);
    expect(last.at < NOW.toISOString()).toBe(true);
    expect(thinReadings(list, NOW)).toHaveLength(list.length);
    expect(list.every((r) => r.seeded)).toBe(true);
  });

  it("reste possible partout : jamais plus pris que la capacité, effectifs constants", () => {
    for (const r of list) {
      for (const l of [r.beds, r.icu, r.field, r.shelters, r.morgues]) {
        expect(l.used).toBeGreaterThanOrEqual(0);
        expect(l.used).toBeLessThanOrEqual(l.total);
      }
      expect(total(r.units)).toBe(total(CURRENT.units));
      expect(total(r.people)).toBe(total(CURRENT.people));
      expect(total(r.vehicles)).toBe(total(CURRENT.vehicles));
    }
  });

  it("raconte le séisme : personne n'est parti avant, et la courbe arrive près de l'état du moment", () => {
    const calm = list.filter((r) => r.at < EVENT);
    expect(calm.every((r) => r.units.deployed === 0 && r.shelters.used === 0 && r.field.total === 0)).toBe(true);
    expect(last.units.deployed).toBeGreaterThan(0.95 * CURRENT.units.deployed);
    expect(last.shelters.used).toBeGreaterThan(0.95 * CURRENT.shelters.used);
  });

  it("supporte un séisme sans date et un séisme de la minute", () => {
    expect(demoReadings(CURRENT, "", NOW).length).toBe(list.length);
    expect(demoReadings(CURRENT, NOW.toISOString(), NOW).length).toBe(list.length);
  });
});
