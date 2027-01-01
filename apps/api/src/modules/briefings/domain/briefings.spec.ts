import { BriefingValidationError, emptyBriefings, findBriefing, fixBriefing, giveBriefing, latestFirst, restoreBriefings, withdrawBriefing, type BriefingActor } from "./briefings";

const OPS: BriefingActor = { by: "b.haddad", byName: "Rachid Haddad", byRole: "far_operations" };
const PCO: BriefingActor = { by: "o.chraibi", byName: "Nabil Chraibi", byRole: "pco_operations" };
const at = (min: number) => new Date(Date.UTC(2027, 0, 1, 10, min)).toISOString();

describe("Le briefing d'une opération", () => {
  it("prend le numéro suivant de son côté, dans son opération", () => {
    let state = emptyBriefings();
    const fix = (op: string, side: "military" | "civil", min: number) => {
      const r = fixBriefing(state, op, { situation: " Le pont tient. ", next: "Surveiller." }, side, side === "civil" ? PCO : OPS, at(min));
      state = r.state;
      return r.briefing;
    };
    expect(fix("INC-1", "military", 0)).toMatchObject({ id: "BRF-1", n: 1, parts: { situation: "Le pont tient.", taken: "", next: "Surveiller." } });
    expect(fix("INC-1", "civil", 1)).toMatchObject({ id: "BRF-2", n: 1 });
    expect(fix("INC-1", "military", 2)).toMatchObject({ id: "BRF-3", n: 2 });
    expect(fix("INC-2", "military", 3)).toMatchObject({ n: 1 });
    expect([...state.briefings].sort(latestFirst).map((b) => b.id)).toEqual(["BRF-4", "BRF-3", "BRF-2", "BRF-1"]);
  });

  it("dit au moins la situation", () => {
    expect(() => fixBriefing(emptyBriefings(), "INC-1", { situation: "  ", next: "x" }, "military", OPS, at(0))).toThrow(BriefingValidationError);
  });

  it("se donne à l'autre côté dans un autre texte, sans changer le sien ; le redonner remplace", () => {
    const { state, briefing } = fixBriefing(emptyBriefings(), "INC-1", { situation: "Complet" }, "military", OPS, at(0));
    const first = giveBriefing(state, briefing.id, { situation: "Pour les civils" }, OPS, at(5));
    const again = giveBriefing(first.state, briefing.id, { situation: "Corrigé" }, OPS, at(9));
    expect(again.briefing).toMatchObject({ n: 1, parts: { situation: "Complet" }, given: { at: at(9), parts: { situation: "Corrigé" } } });
  });

  it("retiré avec un motif, il reste et ne change plus", () => {
    const { state, briefing } = fixBriefing(emptyBriefings(), "INC-1", { situation: "x" }, "military", OPS, at(0));
    expect(() => withdrawBriefing(state, briefing.id, "  ", OPS, at(1))).toThrow(BriefingValidationError);
    const out = withdrawBriefing(state, briefing.id, "Mauvaise opération", OPS, at(1)).state;
    expect(findBriefing(out, briefing.id).withdrawn).toMatchObject({ reason: "Mauvaise opération" });
    expect(() => withdrawBriefing(out, briefing.id, "x", OPS, at(2))).toThrow("déjà retiré");
    expect(() => giveBriefing(out, briefing.id, { situation: "x" }, OPS, at(2))).toThrow("retiré");
  });

  it("relit un état enregistré et reprend la numérotation", () => {
    const { state } = fixBriefing(emptyBriefings(), "INC-1", { situation: "x" }, "military", OPS, at(0));
    const back = restoreBriefings({ briefings: [...state.briefings, { id: "BRF-9" }, null] });
    expect(back).toEqual({ briefings: state.briefings, seq: 1 });
    expect(restoreBriefings("n'importe quoi")).toEqual(emptyBriefings());
  });
});
