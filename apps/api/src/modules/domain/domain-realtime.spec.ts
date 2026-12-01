import { DomainService } from "@/modules/domain/domain.service";
import type { RealtimeEvent, RealtimeService } from "@/modules/realtime/realtime.service";

// ============================================================================
// Un incident créé ou modifié par un opérateur doit apparaître chez les autres
// sans qu'ils rechargent la page. Le domaine annonce chaque rafale de
// changements sur le flux temps réel — une seule fois, et sans données : chaque
// poste relit avec ses propres droits.
// ============================================================================

const incident = {
  type: "fire",
  titre: "Feu de forêt",
  region: "Rabat-Salé-Kénitra",
  sev: "medium" as const,
  st: "open" as const,
  x: 1,
  y: 1,
  ll: [-6.84, 34.02] as [number, number],
};

describe("Domaine — changements annoncés en temps réel", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("une rafale de changements donne UN événement « domain », sans données", () => {
    const d = new DomainService();
    const events: RealtimeEvent[] = [];
    Object.assign(d, { realtime: { emit: (e: RealtimeEvent) => events.push(e) } as Partial<RealtimeService> });

    const inc = d.createIncident(incident);
    d.updateIncident(inc.id, { sev: "high" });
    expect(events).toEqual([]);

    jest.advanceTimersByTime(300);
    expect(events).toEqual([{ kind: "domain" }]);

    d.updateIncident(inc.id, { st: "prog" });
    jest.advanceTimersByTime(300);
    expect(events).toHaveLength(2);
  });

  it("sans flux temps réel (tests, outillage), rien ne casse", () => {
    const d = new DomainService();
    expect(() => d.createIncident(incident)).not.toThrow();
  });
});
