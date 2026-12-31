import { fromLegacy, isLegacy } from "@/modules/comms/infrastructure/legacy";
import { demoCommsState, withoutDemo } from "@/modules/comms/infrastructure/demo-comms";
import { append } from "@/modules/comms/domain/conversations";

describe("Communication — ce qui était enregistré avant", () => {
  const old = {
    categories: [
      { chans: [{ id: "c1", name: "logistique", members: ["Z"] }, { id: "c2", name: "bulletins" }, { id: "c-inc-7", incidentId: "INC-7" }, { id: "v1" }] },
      { chans: [{ id: "dm-a_b", direct: true, members: ["a", "b"] }] },
    ],
    messages: {
      c1: [{ id: 1, who: "A", initials: "A", author: "a", txt: "carburant livré", at: "2026-12-01T07:00:00.000Z" }],
      c2: [{ id: 3, who: "X", initials: "X", txt: "exemple" }],
      "c-inc-7": [{ id: 2, who: "X", initials: "X", txt: "le 3e Bataillon arrive", at: "2026-12-01T08:00:00.000Z" }],
      "dm-a_b": [{ id: 5, who: "A", initials: "A", author: "a", txt: "bonjour", at: "2026-12-01T09:00:00.000Z", readBy: ["b"], deliveredBy: ["b"] }],
    },
  };

  it("garde les conversations directes avec leurs accusés, et passe le canal d'un incident au canal militaire", () => {
    expect(isLegacy(old)).toBe(true);
    const s = fromLegacy(old);
    expect(Object.keys(s.messages).sort()).toEqual(["dm-a_b", "i-inc-7-militaire", "p-c1"]);
    expect(s.directs).toEqual([{ id: "dm-a_b", pair: ["a", "b"], at: "2026-12-01T09:00:00.000Z" }]);
    // Le canal thématique où quelqu'un a écrit se relit encore, fermé ; celui qui ne portait que des exemples disparaît.
    expect(s.privates).toEqual([{ id: "p-c1", name: "logistique", owner: "a", audience: "joint", members: ["a", "z"], invited: [], at: "2026-12-01T07:00:00.000Z", closedAt: "2026-12-01T07:00:00.000Z" }]);
    expect(s).toMatchObject({ lastId: 5, read: { b: { "dm-a_b": 5 } }, delivered: { b: { "dm-a_b": 5 } } });
  });
});

describe("Communication — le jeu de démonstration", () => {
  it("se retire sans emporter ce qu'un opérateur a écrit, ni le canal où il l'a écrit", () => {
    const demo = demoCommsState(new Date("2026-12-31T12:00:00.000Z"));
    const { state } = append(demo, "p-demo-aghbar", { at: "2026-12-31T12:01:00.000Z", author: "b.haddad", who: "B", initials: "BH", txt: "réel" });
    const bare = withoutDemo(state);
    expect(bare.removed).toBe(demo.lastId);
    expect(Object.values(bare.state.messages).flat().map((m) => m.txt)).toEqual(["réel"]);
    expect(bare.state.privates).toHaveLength(1);
    expect(bare.state.directs).toEqual([]);
  });
});
