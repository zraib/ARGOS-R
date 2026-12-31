import {
  ask,
  call,
  close,
  dismiss,
  emptyRequests,
  proposals,
  recognise,
  RelativeConflictError,
  RelativeValidationError,
  reopen,
  review,
  revise,
  search,
  type RequestInput,
  type Trace,
} from "@/modules/families/domain/relatives";

const BY = { by: "z.lahlou", byName: "Z. Lahlou" };
const T0 = "2026-12-31T08:00:00.000Z";
const T1 = "2026-12-31T09:00:00.000Z";
const T2 = "2026-12-31T10:00:00.000Z";

const place = { name: "Amizmiz" };
const family: Trace = { key: "family:FA-0003", source: "shelter", state: "sheltered", name: "Hassan Amghar", people: 7, place, at: T0 };
const wounded: Trace = { key: "victim:VIC-1", source: "hospital", state: "injured", name: "Brahim Ait Oussaid", place, age: 50, sex: "m", at: T0 };
const body: Trace = { key: "record:DVI-9", source: "morgue", state: "dead", name: "Brahim Aït Oussaïd", place, age: 51, sex: "m", signed: false, at: T1 };

const input = (over: Partial<RequestInput["sought"]> = {}): RequestInput => ({
  incidentId: "INC-1",
  caller: { name: "Youssef Aït Oussaïd", phone: "06 61 00 00 02", link: "Son fils" },
  sought: { lastName: "Aït Oussaïd", firstName: "Brahim", sex: "m", age: 52, ...over },
});
const asked = (traces: Trace[] = [family]) => ask(emptyRequests(), input(), traces, BY, T0);

describe("Recherche d'un proche", () => {
  it("cherche dans tous les registres à la fois, et écarte ce qui ne peut pas être la personne", () => {
    expect(search(input().sought, [family, wounded, body]).map((h) => h.key)).toEqual(["record:DVI-9", "victim:VIC-1"]);
    expect(search({ ...input().sought, sex: "f" }, [wounded])).toEqual([]);
    expect(search({ ...input().sought, age: 20 }, [wounded])).toEqual([]);
    // Le chef de famille porte le nom ; la personne cherchée peut être un des siens.
    expect(search({ lastName: "Amghar", firstName: "Samira", sex: "f", age: 9 }, [family])).toMatchObject([{ key: family.key, closeness: "family" }]);
  });

  it("demande un numéro où rappeler et un nom à chercher", () => {
    expect(() => ask(emptyRequests(), { ...input(), caller: { name: "Youssef", phone: "06" } }, [], BY, T0)).toThrow(RelativeValidationError);
    expect(() => ask(emptyRequests(), input({ lastName: " " }), [], BY, T0)).toThrow(RelativeValidationError);
    expect(() => ask(emptyRequests(), input({ age: 130 }), [], BY, T0)).toThrow(RelativeValidationError);
  });

  it("une nouvelle entrée qui ressemble alerte une fois, une piste écartée ne revient pas", () => {
    const { state } = asked();
    const first = review(state, [family, wounded], T1);
    expect(first.news).toMatchObject([{ step: "hit", trace: { key: wounded.key } }]);
    expect(review(first.state, [family, wounded], T2).news).toEqual([]);

    const out = dismiss(first.state, first.state.items[0], wounded.key, T2);
    expect(proposals(out.request, [wounded, body]).map((h) => h.key)).toEqual([body.key]);
  });

  it("une parenté de nom s'ajoute aux pistes sans alerter, sauf si la famille n'a donné que le nom", () => {
    const kin: Trace = { ...family, key: "family:FA-0009", name: "Omar Aït Oussaïd" };
    const quiet = review(asked().state, [kin], T1);
    expect(quiet.news).toEqual([]);
    expect(quiet.state.items[0].known).toMatchObject({ [kin.key]: T1 });
    expect(review(quiet.state, [kin], T2).state).toBe(quiet.state);

    const bare = ask(emptyRequests(), input({ firstName: undefined }), [], BY, T0);
    expect(review(bare.state, [kin], T1).news).toMatchObject([{ step: "hit", trace: { key: kin.key } }]);
  });

  it("reconnue, la famille est rappelée : jointe, la demande se ferme", () => {
    const { state, request } = asked([wounded]);
    expect(() => call(state, request, undefined, { result: "reached" }, BY, T1)).toThrow(RelativeConflictError);
    const found = recognise(state, request, wounded, BY, T1);
    expect(found.request.stage).toBe("located");
    const busy = call(found.state, found.request, wounded, { result: "no_answer" }, BY, T1);
    expect(busy.request).toMatchObject({ stage: "located", calls: [{ result: "no_answer" }] });
    const told = call(busy.state, busy.request, wounded, { result: "reached", note: "Hôpital Avicenne" }, BY, T2);
    expect(told.request).toMatchObject({ stage: "closed", closed: { how: "informed", at: T2 } });
    expect(told.request.calls).toHaveLength(2);
    expect(() => call(told.state, told.request, wounded, { result: "reached" }, BY, T2)).toThrow(RelativeConflictError);
  });

  it("un décès attend la signature de l'identité, et la signature alerte", () => {
    const { state, request } = asked([body]);
    const found = recognise(state, request, body, BY, T1);
    const invited = call(found.state, found.request, body, { result: "reached", note: "Invité à se présenter" }, BY, T1);
    expect(invited.request.stage).toBe("located");
    expect(review(invited.state, [body], T2).news).toEqual([]);

    const signed = { ...body, signed: true, at: T2 };
    const after = review(invited.state, [signed], T2);
    expect(after.news).toMatchObject([{ step: "outcome", request: { id: request.id } }]);
    expect(review(after.state, [signed], T2).news).toEqual([]);
    expect(call(after.state, after.state.items[0], signed, { result: "reached" }, BY, T2).request.stage).toBe("closed");
  });

  it("une personne déclarée disparue n'est pas retrouvée : la demande attend de ses nouvelles", () => {
    const missing: Trace = { ...wounded, state: "missing", source: "field" };
    const { state, request } = asked([missing]);
    const found = recognise(state, request, missing, BY, T1);
    const told = call(found.state, found.request, missing, { result: "reached" }, BY, T1);
    expect(told.request.stage).toBe("located");
    expect(review(told.state, [wounded], T2).news).toMatchObject([{ step: "outcome", trace: { state: "injured" } }]);
  });

  it("une erreur se défait : ce n'était pas elle, ou la demande se rouvre", () => {
    const { state, request } = asked([wounded]);
    const found = recognise(state, request, wounded, BY, T1);
    const undone = dismiss(found.state, found.request, wounded.key, T1).request;
    expect(undone.stage).toBe("searching");
    expect(undone.match).toBeUndefined();

    expect(() => close(state, request, { how: "informed" }, BY, T1)).toThrow(RelativeValidationError);
    const closed = close(found.state, found.request, { how: "found_by_family" }, BY, T1);
    expect(() => revise(closed.state, closed.request, {}, [], T2)).toThrow(RelativeConflictError);
    expect(reopen(closed.state, closed.request, T2).request).toMatchObject({ stage: "located", match: { trace: { key: wounded.key } } });
  });

  it("corriger le nom relance la recherche sans crier à la nouveauté", () => {
    const { state, request } = asked([family, wounded]);
    const next = revise(state, request, { sought: { lastName: "Amghar" } }, [family, wounded], T1);
    expect(proposals(next.request, [family, wounded]).map((h) => h.key)).toEqual([family.key]);
    expect(review(next.state, [family, wounded], T2).news).toEqual([]);
  });
});
