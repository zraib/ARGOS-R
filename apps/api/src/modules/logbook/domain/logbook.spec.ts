import { LogValidationError, amendEntry, emptyLogbook, newestFirst, recordEntry, restoreLogbook, strikeEntry, type LogActor, type LogInput } from "./logbook";

const NOW = "2027-01-01T10:00:00.000Z";
const LATER = "2027-01-01T10:20:00.000Z";
const CHEF: LogActor = { by: "t.mansouri", byName: "Tarik Mansouri", byRole: "far_chef" };
const OPS: LogActor = { by: "b.haddad", byName: "Bilal Haddad", byRole: "far_operations" };
const line = (over: Partial<LogInput> = {}): LogInput => ({ at: "2027-01-01T09:30:00.000Z", event: "Réplique ressentie à Ijoukak", ...over });
const one = (over?: Partial<LogInput>) => recordEntry(emptyLogbook(), "INC-1", line(over), "military", CHEF, NOW);

describe("la main courante d'une opération", () => {
  it("numérote par opération et par côté, à l'heure des faits", () => {
    let { state } = one();
    state = recordEntry(state, "INC-2", line(), "military", CHEF, NOW).state;
    state = recordEntry(state, "INC-1", line(), "civil", CHEF, NOW).state;
    const last = recordEntry(state, "INC-1", line({ at: "2027-01-01T08:00:00.000Z" }), "military", OPS, NOW);
    expect(last.entry).toMatchObject({ id: "MC-4", n: 2, audience: "side", recordedAt: NOW, byName: "Bilal Haddad" });
    expect(last.state.entries.filter((e) => e.incidentId === "INC-1" && e.side === "military").sort(newestFirst).map((e) => e.n)).toEqual([1, 2]);
  });

  it("refuse une ligne vide, une heure à venir ou illisible", () => {
    for (const bad of [{ event: "  " }, { at: "2027-01-01T10:30:00.000Z" }, { at: "hier" }, { audience: "moi" }]) expect(() => one(bad)).toThrow(LogValidationError);
    expect(one({ event: undefined, action: "Renfort demandé" }).entry).toMatchObject({ action: "Renfort demandé" });
    expect(one({ at: "2027-01-01T10:01:00.000Z" }).entry.at).toBe("2027-01-01T10:01:00.000Z");
  });

  it("une correction garde ce qui était écrit ; la partager n'en est pas une", () => {
    const { state, entry } = one({ source: "Radio" });
    const fixed = amendEntry(state, entry.id, line({ event: "Réplique M4.2 à Ijoukak", source: "Radio" }), OPS, LATER);
    expect(fixed.entry).toMatchObject({ event: "Réplique M4.2 à Ijoukak", by: "t.mansouri" });
    expect(fixed.entry.revisions).toEqual([{ at: entry.at, event: entry.event, source: "Radio", revisedAt: LATER, revisedBy: "b.haddad", revisedByName: "Bilal Haddad" }]);
    const shared = amendEntry(state, entry.id, line({ source: "Radio", audience: "all" }), OPS, LATER);
    expect(shared.entry).toMatchObject({ audience: "all" });
    expect(shared.entry.revisions).toBeUndefined();
    expect(amendEntry(state, entry.id, line({ source: "Radio" }), OPS, LATER).entry).toBe(entry);
  });

  it("une ligne rayée reste, avec son motif, et ne se corrige plus", () => {
    const { state, entry } = one();
    expect(() => strikeEntry(state, entry.id, " ", OPS, LATER)).toThrow(LogValidationError);
    const struck = strikeEntry(state, entry.id, "Doublon", OPS, LATER);
    expect(struck.state.entries).toHaveLength(1);
    expect(struck.entry).toMatchObject({ event: entry.event, struck: { reason: "Doublon", byName: "Bilal Haddad" } });
    expect(() => amendEntry(struck.state, entry.id, line(), OPS, LATER)).toThrow(LogValidationError);
    expect(() => strikeEntry(struck.state, entry.id, "Encore", OPS, LATER)).toThrow(LogValidationError);
  });

  it("relit ce qui a la forme d'une ligne, et reprend le compte", () => {
    const { state } = one();
    expect(restoreLogbook({ entries: [...state.entries, { id: "MC-9" }], seq: 0 })).toEqual({ entries: state.entries, seq: 1 });
    expect(restoreLogbook(null)).toEqual(emptyLogbook());
  });
});
