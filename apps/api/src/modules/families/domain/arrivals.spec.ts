import { announce, awaited, awaitedIn, closeArrival, emptyArrivals, pendingFor, receive, restoreArrivals } from "@/modules/families/domain/arrivals";
import { FamilyConflictError, FamilyNotFoundError, FamilyValidationError } from "@/modules/families/domain/households";

const BY = { by: "m.terrain", byName: "Sgt. H. Sebti" };
const NOW = "2027-01-01T10:00:00.000Z";
const tnirt = { shelterId: "AB-03", incidentId: "INC-2616", damageId: "EV-8801", from: " Maisons en pisé ·  Douar Tnirt ", people: 46 };

describe("Arrivées annoncées à un abri", () => {
  it("annoncer réserve les places, recevoir les rend famille par famille", () => {
    let { state } = announce(emptyArrivals(), tnirt, BY, NOW);
    expect(state.items[0]).toMatchObject({ id: "AR-001", from: "Maisons en pisé · Douar Tnirt", people: 46, received: 0, ...BY });
    expect(awaitedIn(state, "AB-03")).toBe(46);
    state = receive(state, "AB-03", "AR-001", 6);
    expect(awaited(state.items[0])).toBe(40);
    state = receive(state, "AB-03", "AR-001", 44);
    expect(pendingFor(state, "AB-03")).toEqual([]);
    expect(() => receive(state, "AB-03", "AR-001", 1)).toThrow(FamilyConflictError);
  });

  it("ceux qui ne viennent plus se retirent, ceux qui sont arrivés restent comptés", () => {
    let { state } = announce(emptyArrivals(), tnirt, BY, NOW);
    state = receive(state, "AB-03", "AR-001", 30);
    state = closeArrival(state, "AR-001", BY, NOW);
    expect(state.items[0]).toMatchObject({ people: 46, received: 30, closed: { at: NOW } });
    expect(awaitedIn(state, "AB-03")).toBe(0);
    expect(() => closeArrival(state, "AR-001", BY, NOW)).toThrow(FamilyConflictError);
  });

  it("refuse une annonce vide, un autre abri, une annonce inconnue", () => {
    expect(() => announce(emptyArrivals(), { ...tnirt, people: 0 }, BY, NOW)).toThrow(FamilyValidationError);
    expect(() => announce(emptyArrivals(), { ...tnirt, from: " " }, BY, NOW)).toThrow(FamilyValidationError);
    const { state } = announce(emptyArrivals(), tnirt, BY, NOW);
    expect(() => receive(state, "AB-01", "AR-001", 4)).toThrow(FamilyNotFoundError);
    expect(() => receive(state, "AB-03", "AR-009", 4)).toThrow(FamilyNotFoundError);
  });

  it("relit un registre enregistré sans réutiliser un numéro", () => {
    const { state } = announce(emptyArrivals(), tnirt, BY, NOW);
    const back = restoreArrivals(JSON.parse(JSON.stringify({ items: [...state.items, { id: "AR-9" }], seq: 4 })));
    expect(back.items).toHaveLength(1);
    expect(back.seq).toBe(4);
  });
});
