import { CapacityHistoryService } from "@/modules/capacity-history/application/capacity-history.service";
import type { ReadingSeries, ReadingsState } from "@/modules/capacity-history/domain/readings";
import type { ReadingsClock, ReadingsStore } from "@/modules/capacity-history/ports/capacity-history.ports";

const series = (used: number): ReadingSeries => ({
  beds: { total: 100, used },
  icu: { total: 10, used: 1 },
  field: { total: 0, used: 0 },
  shelters: { total: 0, used: 0 },
  morgues: { total: 0, used: 0 },
  units: { ready: 1, standby: 0, deployed: 0 },
  people: { available: 1, deployed: 0, rest: 0, unavailable: 0 },
  vehicles: { available: 1, engaged: 0, maintenance: 0, out_of_service: 0 },
});

function station(saved: ReadingsState = { readings: [] }) {
  let now = Date.parse("2026-06-15T12:00:00.000Z");
  let used = 10;
  let tick: (() => void) | null = null;
  const store: ReadingsStore & { last: ReadingsState } = { last: saved, load: () => saved, save: (s) => void (store.last = s) };
  const clock: ReadingsClock = {
    now: () => new Date(now),
    every: (_ms, fn) => {
      tick = fn;
      return () => void (tick = null);
    },
  };
  const service = new CapacityHistoryService(store, { current: () => series(used) }, clock);
  return {
    service,
    store,
    ticking: () => tick !== null,
    after: (minutes: number, beds: number) => {
      now += minutes * 60_000;
      used = beds;
    },
    tick: () => tick?.(),
  };
}

describe("Relevés de capacité — service", () => {
  it("prend un relevé au démarrage puis à chaque passage, et s'arrête", () => {
    const s = station();
    s.service.start();
    s.after(15, 20);
    s.tick();
    expect(s.store.last.readings.map((r) => r.beds.used)).toEqual([10, 20]);
    s.service.halt();
    expect(s.ticking()).toBe(false);
  });

  it("un second démarrage n'ouvre pas une seconde cadence et ne double pas le relevé", () => {
    const s = station();
    s.service.start();
    s.service.start();
    expect(s.store.last.readings).toHaveLength(1);
  });

  it("rend l'état du moment en dernier point, sans l'enregistrer", () => {
    const s = station();
    s.service.start();
    s.after(10, 42);
    const view = s.service.view(24, () => true);
    expect(view.readings.map((r) => r.beds?.used)).toEqual([10, 42]);
    expect(s.store.last.readings).toHaveLength(1);
  });

  it("sème la démonstration une fois, et la retire sans toucher aux relevés réels", () => {
    const s = station();
    const demo = { at: "2026-06-14T12:00:00.000Z", ...series(1) };
    expect(s.service.sowDemo([demo])).toBe(1);
    expect(s.service.sowDemo([demo])).toBe(0);
    s.service.record();
    expect(s.service.dropDemo()).toBe(1);
    expect(s.store.last.readings.map((r) => r.beds.used)).toEqual([10]);
    expect(s.service.dropDemo()).toBe(0);
  });
});
