import { addReading, readableHours, readableReadings, restoreReadings, thinReadings, type CapacityReading } from "@/modules/capacity-history/domain/readings";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

const reading = (at: string, used = 10): CapacityReading => ({
  at,
  beds: { total: 100, used },
  icu: { total: 10, used: 5 },
  field: { total: 0, used: 0 },
  shelters: { total: 0, used: 0 },
  morgues: { total: 20, used: 2 },
  units: { ready: 5, standby: 3, deployed: 2 },
  people: { available: 4, deployed: 3, rest: 2, unavailable: 1 },
  vehicles: { available: 4, engaged: 3, maintenance: 2, out_of_service: 1 },
});

describe("Relevés de capacité — conservation", () => {
  it("garde chaque relevé pendant 48 heures", () => {
    const list = [ago(1.75), ago(1.5), ago(1.25), ago(1)].map((at) => reading(at));
    expect(thinReadings(list, NOW)).toHaveLength(4);
  });

  it("au-delà de 48 heures, ne garde que le dernier relevé de chaque heure", () => {
    const list = [ago(72), ago(71.75), ago(71.5), ago(71.25), ago(71)].map((at, i) => reading(at, i));
    expect(thinReadings(list, NOW).map((r) => r.beds.used)).toEqual([3, 4]);
  });

  it("oublie un relevé de plus de 14 jours et un relevé daté du futur", () => {
    const list = [reading(ago(15 * 24)), reading(ago(5)), reading(ago(-2))];
    expect(thinReadings(list, NOW).map((r) => r.at)).toEqual([ago(5)]);
  });

  it("remplace un relevé pris moins de cinq minutes plus tôt", () => {
    const list = addReading([reading(ago(1), 1), reading(ago(0.05), 2)], reading(NOW.toISOString(), 3), NOW);
    expect(list.map((r) => r.beds.used)).toEqual([1, 3]);
  });

  it("relit un état abîmé sans tomber : chiffres refaits, relevés sans date écartés", () => {
    const state = restoreReadings({ readings: [{ at: "pas une date" }, null, { at: ago(1), beds: { total: "x", used: -4 } }] });
    expect(state.readings).toHaveLength(1);
    expect(state.readings[0].beds).toEqual({ total: 0, used: 0 });
    expect(state.readings[0].vehicles.out_of_service).toBe(0);
    expect(restoreReadings(null)).toEqual({ readings: [] });
  });
});

describe("Relevés de capacité — lecture", () => {
  it("ramène la durée demandée à ce que la station garde", () => {
    expect(readableHours(undefined)).toBe(168);
    expect(readableHours(0)).toBe(1);
    expect(readableHours(10_000)).toBe(336);
  });

  it("finit sur l'état du moment et ne remonte pas plus loin que demandé", () => {
    const list = [reading(ago(30), 1), reading(ago(3), 2)];
    const out = readableReadings(list, reading(NOW.toISOString(), 9), 24, NOW, () => true);
    expect(out.map((r) => r.beds?.used)).toEqual([2, 9]);
  });

  it("n'inclut que les séries ouvertes : une série fermée est absente, pas à zéro", () => {
    const out = readableReadings([], reading(NOW.toISOString()), 24, NOW, (k) => k === "morgues");
    expect(Object.keys(out[0]).sort()).toEqual(["at", "morgues"]);
  });

  it("ne rend rien à qui n'a aucune série", () => {
    expect(readableReadings([reading(ago(1))], reading(NOW.toISOString()), 24, NOW, () => false)).toEqual([]);
  });
});
