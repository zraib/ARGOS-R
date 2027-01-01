import { measure, mean, spread, type OrderFact, type TriageFact } from "@/modules/analytics/domain/delays";

// ============================================================================
// Les délais se mesurent sur des horodatages enregistrés, jamais sur une supposition.
// ============================================================================

const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
const PERIOD = { from: T0 - 30 * 86_400_000, to: T0 + 86_400_000 };
const order = (issued: number, steps: { accept?: number; depart?: number; site?: number } = {}): OrderFact => ({
  issuedAt: at(issued),
  ...(steps.accept !== undefined ? { acceptedAt: at(issued + steps.accept) } : {}),
  milestones: [
    ...(steps.depart !== undefined ? [{ key: "en_route", at: at(issued + steps.depart) }] : []),
    ...(steps.site !== undefined ? [{ key: "on_site", at: at(issued + steps.site) }] : []),
  ],
});
const tag = (moves: [number, string][]): TriageFact => ({
  color: "red",
  stage: moves.at(-1)?.[1] ?? "site",
  triagedAt: at(0),
  history: [{ kind: "tagged", at: at(0) }, ...moves.map(([min, stage]) => ({ kind: "moved", at: at(min), stage }))],
});

describe("délais — étape par étape", () => {
  it("une étape non franchie ne compte pas ; un ordre sans acceptation notée garde son délai de bout en bout", () => {
    const m = measure([order(0, { depart: 3, site: 12 }), order(0, { accept: 1 })], [], PERIOD);
    expect(m).toEqual({ alert_accept: [1], accept_depart: [], depart_onsite: [9], alert_onsite: [12], triage_evac: [], evac_admit: [] });
  });

  it("ne retient que les étapes franchies dans la période, et jamais un délai négatif ou illisible", () => {
    const m = measure(
      [
        order(-40 * 1440, { site: 20 }), // trop ancien
        order(2 * 1440, { site: 10 }), // arrivée après la période
        { issuedAt: at(60), milestones: [{ key: "on_site", at: at(0) }] }, // arrivée avant l'alerte
        { issuedAt: "pas une date", milestones: [{ key: "on_site", at: at(0) }] },
        order(0, { site: 15 }),
      ],
      [],
      PERIOD,
    );
    expect(m.alert_onsite).toEqual([15]);
  });

  it("une évacuation annulée puis reprise : l'admission se mesure depuis le dernier départ", () => {
    const m = measure([], [tag([[10, "evacuating"], [30, "site"], [60, "evacuating"], [90, "hospital"]])], PERIOD);
    expect([m.triage_evac, m.evac_admit]).toEqual([[10], [30]]);
  });

  it("une admission sans départ noté ne donne pas de trajet", () => {
    expect(measure([], [tag([[40, "hospital"]])], PERIOD).evac_admit).toEqual([]);
  });
});

describe("délais — ce qu'on en lit", () => {
  it("la médiane ne se laisse pas tirer par une unité venue de loin", () => {
    expect(spread([20, 30, 40, 850])).toEqual({ samples: 4, median: 35, slow: 850 });
    expect(mean([20, 30, 40, 850])).toBe(235);
  });

  it("à partir de dix mesures, le délai long est celui que neuf cas sur dix tiennent", () => {
    expect(spread(Array.from({ length: 10 }, (_, i) => (i + 1) * 10))).toEqual({ samples: 10, median: 55, slow: 90 });
  });

  it("sans mesure, il n'y a rien à dire", () => {
    expect([spread([]), mean([])]).toEqual([null, null]);
  });
});
