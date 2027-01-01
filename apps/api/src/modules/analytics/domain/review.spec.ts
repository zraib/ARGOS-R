import { buildReview, MONTHS_BACK, type OperationFact } from "@/modules/analytics/domain/review";
import type { OrderFact } from "@/modules/analytics/domain/delays";

// ============================================================================
// Le retour d'expérience : ce qui revient, quand, en combien de temps, et ce
// qu'on en a retenu. Les comptes ne nomment rien ; une opération n'est nommée
// qu'à celui qui la voit.
// ============================================================================

const NOW = new Date(2026, 10, 18, 15, 0); // mercredi 18 novembre 2026, 15 h
const local = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0).toISOString();
const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();
const op = (id: string, over: Partial<OperationFact> = {}): OperationFact => ({ id, title: `Opération ${id}`, type: "flood", region: "Souss-Massa", createdAt: local(2026, 11, 2), closed: false, ...over });
const order = (incidentId: string, issuedAt: string, site?: number): OrderFact => ({ incidentId, issuedAt, milestones: site === undefined ? [] : [{ key: "on_site", at: plus(issuedAt, site) }] });
const all = () => true;
const review = (operations: OperationFact[], orders: OrderFact[] = [], sees: (id: string) => boolean = all) => buildReview({ operations, orders, triage: [] }, sees, NOW);

describe("retour d'expérience — ce qui revient", () => {
  it("compte par région et par nature, le plus fréquent d'abord, avec la dernière date", () => {
    const r = review([
      op("A", { createdAt: local(2026, 2, 3) }),
      op("B", { createdAt: local(2026, 11, 2) }),
      op("C", { type: "wildfire", region: "Tanger-Tétouan-Al Hoceïma", createdAt: local(2026, 8, 9) }),
    ]);
    expect(r.operations).toBe(3);
    expect(r.recurring).toEqual([
      { region: "Souss-Massa", type: "flood", operations: 2, last: local(2026, 11, 2) },
      { region: "Tanger-Tétouan-Al Hoceïma", type: "wildfire", operations: 1, last: local(2026, 8, 9) },
    ]);
  });

  it("garde treize mois, pour voir le même mois de l'an dernier ; avant, sans date ou dans le futur, rien ne compte", () => {
    const r = review([op("vieux", { createdAt: local(2025, 10, 31) }), op("an dernier", { createdAt: local(2025, 11, 1, 0) }), op("sans date", { createdAt: undefined }), op("demain", { createdAt: local(2026, 11, 19) })]);
    expect(r.reviews.map((o) => o.id)).toEqual(["an dernier"]);
    expect(r.months).toHaveLength(MONTHS_BACK + 1);
    expect([r.months[0], r.months.at(-1)]).toEqual([{ month: "2025-11", types: [{ type: "flood", operations: 1 }] }, { month: "2026-11", types: [] }]);
    expect(r.since).toBe(new Date(2025, 10, 1).toISOString());
  });

  it("range les déclarations par jour de la semaine, lundi en tête, et par tranche de six heures", () => {
    const r = review([op("lundi matin", { createdAt: local(2026, 11, 2, 6) }), op("lundi, 11 h", { createdAt: local(2026, 11, 9, 11) }), op("dimanche soir", { createdAt: local(2026, 11, 8, 23) })]);
    expect(r.hours).toEqual([{ day: 0, slot: 1, operations: 2 }, { day: 6, slot: 3, operations: 1 }]);
  });
});

describe("retour d'expérience — en combien de temps", () => {
  const a = op("A", { createdAt: local(2026, 11, 2), closed: true, closedAt: local(2026, 11, 2, 16) });
  const b = op("B", { region: "Fès-Meknès", type: "coldwave", createdAt: local(2026, 1, 5), closed: true, closedAt: local(2026, 1, 7) });

  it("donne l'arrivée sur zone par région, la plus lente d'abord, et la durée par nature", () => {
    const r = review([a, b], [order("A", plus(a.createdAt!, 5), 30), order("A", plus(a.createdAt!, 5), 50), order("B", plus(b.createdAt!, 10), 200), order("inconnue", a.createdAt!, 10)]);
    expect(r.arrivalByRegion).toEqual([
      { region: "Fès-Meknès", samples: 1, median: 200, slow: 200 },
      { region: "Souss-Massa", samples: 2, median: 40, slow: 50 },
    ]);
    expect(r.arrival?.samples).toBe(4);
    expect(r.lastedByType).toEqual([{ type: "coldwave", samples: 1, median: 2880, slow: 2880 }, { type: "flood", samples: 1, median: 360, slow: 360 }]);
  });

  it("le premier moyen sur zone se compte depuis la déclaration, et la première arrivée l'emporte", () => {
    const r = review([a], [order("A", plus(a.createdAt!, 5), 50), order("A", plus(a.createdAt!, 12), 20), order("A", a.createdAt!)]);
    expect(r.reviews[0]).toMatchObject({ firstOnSite: 32, lasted: 360, closed: true });
  });

  it("une opération qui court n'a ni durée ni leçon ; rouverte, elle perd les siennes", () => {
    const r = review([op("A", { closedAt: local(2026, 11, 3), lesson: { text: "Retenu", byName: "X" } })]);
    expect(r.reviews[0]).toMatchObject({ firstOnSite: null, lasted: null, lesson: null, casualties: null });
    expect(r.lastedByType).toEqual([]);
  });

  it("sans aucun fait, il n'y a aucun chiffre", () => {
    expect(review([])).toMatchObject({ operations: 0, recurring: [], hours: [], steps: [], arrival: null, arrivalByRegion: [], lastedByType: [], reviews: [] });
  });
});

describe("retour d'expérience — qui lit quoi", () => {
  it("les comptes portent sur la station, les noms et les bilans sur ce que le compte voit", () => {
    const secret = op("B", { title: "Ne pas nommer", casualties: { dead: 3, injured: 4, missing: 0 }, closed: true, closedAt: local(2026, 11, 2, 12), lesson: { text: "Ne pas citer", byName: "X" } });
    const r = review([op("A"), secret], [], (id) => id === "A");
    expect([r.operations, r.recurring[0].operations]).toEqual([2, 2]);
    expect(r.reviews.map((o) => o.id)).toEqual(["A"]);
    expect(JSON.stringify(r)).not.toMatch(/Ne pas/);
  });
});
