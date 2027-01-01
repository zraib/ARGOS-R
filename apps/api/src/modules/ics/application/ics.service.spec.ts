// ============================================================================
// IRIS — cas d'usage des formulaires ICS, avec des adaptateurs en mémoire
// ============================================================================

import { IcsService, type IcsReader } from "@/modules/ics/application/ics.service";
import { IcsNotFoundError, IcsValidationError, emptyIcsState, type IcsState } from "@/modules/ics/domain/ics";
import { demoIcsState, withoutDemo } from "@/modules/ics/infrastructure/demo-ics";
import type { IcsStore } from "@/modules/ics/ports/ics.ports";

class MemoryStore implements IcsStore {
  saved: IcsState[] = [];
  constructor(private initial: IcsState = emptyIcsState()) {}
  load(): IcsState {
    return this.initial;
  }
  save(state: IcsState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as IcsState);
  }
}

const rights = { canCreate: true, canEdit: true, canDelete: false };
const INCIDENTS = new Set(["INC-2616", "INC-2617"]);

/** Un lecteur qui voit tous les incidents, ou ceux donnés. */
const reader = (username = "y.tazi", visible?: string[]): IcsReader => ({
  username,
  rights,
  cites: () => false,
  sees: (id) => (visible ? visible.includes(id) : true),
});

function setup(initial?: IcsState) {
  const store = new MemoryStore(initial);
  let events = 0;
  const moved: [string, string, string | undefined][] = [];
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new IcsService(
    store,
    { nameOf: (u) => (u === "y.tazi" ? "Cne. Y. Tazi" : "") },
    { exists: (id) => INCIDENTS.has(id) },
    { changed: () => void events++, moved: (f, submitter) => void moved.push([f.id, f.status, submitter]) },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, moved, events: () => events };
}

describe("IcsService", () => {
  it("ouvre des formulaires au nom du compte, à l'heure du serveur, et les sert le dernier modifié d'abord", () => {
    const { service, store, events } = setup();
    service.create({ kind: "201", incidentId: "INC-2616" }, reader());
    service.create({ kind: "202", incidentId: "INC-2617", period: "J0" }, reader("m.inconnu"));
    const v = service.edit("FI-1", { sections: { situation: "Séisme" } }, reader());
    expect(v.forms.map((f) => [f.id, f.byName, f.updatedAt])).toEqual([
      ["FI-1", "Cne. Y. Tazi", "2026-12-15T10:03:00.000Z"],
      ["FI-2", "m.inconnu", "2026-12-15T10:02:00.000Z"],
    ]);
    expect(v).toMatchObject(rights);
    expect(store.saved.at(-1)).toMatchObject({ seq: 2 });
    expect(events()).toBe(3);
  });

  it("refuse un incident inconnu ou hors de portée, de la même façon", () => {
    const { service, events } = setup();
    expect(() => service.create({ kind: "201", incidentId: "INC-9999" }, reader())).toThrow(IcsNotFoundError);
    expect(() => service.create({ kind: "201", incidentId: "INC-2617" }, reader("y.tazi", ["INC-2616"]))).toThrow(IcsNotFoundError);
    expect(() => service.create({ kind: "201", incidentId: "" }, reader())).toThrow(IcsValidationError);
    expect(events()).toBe(0);
  });

  it("ne montre et ne laisse toucher que les formulaires des incidents que le compte voit", () => {
    const { service } = setup();
    service.create({ kind: "201", incidentId: "INC-2616" }, reader());
    service.create({ kind: "201", incidentId: "INC-2617" }, reader());
    const deploye = reader("y.tazi", ["INC-2616"]);
    expect(service.view(deploye).forms.map((f) => f.id)).toEqual(["FI-1"]);
    expect(service.view(reader("y.tazi", [])).forms).toEqual([]);
    expect(() => service.edit("FI-2", { period: "x" }, deploye)).toThrow(IcsNotFoundError);
    expect(() => service.setStatus("FI-2", "review", deploye)).toThrow(IcsNotFoundError);
    expect(() => service.remove("FI-2", deploye)).toThrow(IcsNotFoundError);
  });

  it("une modification sans changement n'écrit ni ne diffuse rien", () => {
    const { service, store, events } = setup();
    service.create({ kind: "214", incidentId: "INC-2616", sections: { unit: "PC" } }, reader());
    const avant = { saved: store.saved.length, events: events() };
    service.edit("FI-1", { sections: { unit: " PC " } }, reader());
    expect({ saved: store.saved.length, events: events() }).toEqual(avant);
  });

  it("l'approbation porte le nom de qui approuve, et chaque passage se dit avec celui qui avait soumis", () => {
    const { service, moved } = setup();
    service.create({ kind: "202", incidentId: "INC-2616", sections: { safety: "Casque" } }, reader());
    expect(service.setStatus("FI-1", "review", reader()).forms[0].next).toEqual(["draft"]);
    expect(service.view(reader("k.benjelloun")).forms[0].next).toEqual(["approved", "draft"]);
    expect(service.view({ ...reader("k.benjelloun"), rights: { ...rights, canEdit: false } }).forms[0].next).toEqual([]);
    const v = service.setStatus("FI-1", "approved", reader("k.benjelloun"));
    expect(v.forms[0]).toMatchObject({ status: "approved", approved: { by: "k.benjelloun", byName: "k.benjelloun" } });
    expect(moved).toEqual([["FI-1", "review", undefined], ["FI-1", "approved", "y.tazi"]]);
  });

  it("un brouillon reste entre ceux qui rédigent ; les autres le lisent une fois soumis", () => {
    const { service } = setup();
    service.create({ kind: "202", incidentId: "INC-2616", sections: { objectives: "Tenir la RN10" } }, reader());
    const wali: IcsReader = { ...reader("w.marrakech"), rights: { canCreate: false, canEdit: false, canDelete: false } };
    expect(service.view(wali).forms).toEqual([]);
    service.setStatus("FI-1", "review", reader());
    expect(service.view(wali).forms).toMatchObject([{ id: "FI-1", next: [] }]);
  });

  it("un incident supprimé emporte ses formulaires ; seuls ceux des opérateurs retiennent un incident d'exemple", () => {
    const { service, events } = setup(demoIcsState(new Date("2026-12-15T12:00:00Z")));
    expect(service.documents("INC-2616")).toBe(false);
    service.create({ kind: "214", incidentId: "INC-2616" }, reader());
    expect(service.documents("INC-2616")).toBe(true);
    const avant = events();
    expect(service.dropIncident("INC-2617")).toBe(0);
    expect(events()).toBe(avant);
    expect(service.dropIncident("INC-2616")).toBe(9);
    expect(service.view(reader()).forms).toEqual([]);
  });

  it("ne sert pas le marqueur de démonstration", () => {
    const { service } = setup(demoIcsState(new Date("2026-12-15T12:00:00Z")));
    expect(service.view(reader()).forms.every((f) => !("seeded" in f))).toBe(true);
  });
});

describe("Formulaires ICS de démonstration", () => {
  const now = new Date();
  const demo = demoIcsState(now);

  it("huit formulaires du séisme d'Al Haouz, une nature chacun, jamais datés dans le futur", () => {
    expect(demo.forms.map((f) => f.kind)).toEqual(["201", "202", "203", "204", "205", "206", "209", "214"]);
    expect(demo.forms.every((f) => f.incidentId === "INC-2616" && f.seeded === true)).toBe(true);
    for (const f of demo.forms) {
      expect(Date.parse(f.updatedAt)).toBeLessThanOrEqual(now.getTime());
      expect(f.createdAt <= f.updatedAt).toBe(true);
      expect(f.history[0].kind).toBe("created");
      expect(f.status === "approved").toBe(f.approved !== null);
    }
    expect(demo.forms.map((f) => f.status)).toEqual(["approved", "approved", "review", "review", "approved", "draft", "draft", "approved"]);
    expect(demo.seq).toBe(8);
  });

  it("partent tous avec SEED_DEMO_DATA=off, et eux seuls", () => {
    const { service, store } = setup(demo);
    service.create({ kind: "201", incidentId: "INC-2616" }, reader());
    // L'état du service n'est pas exposé : on relit ce qu'il a enregistré.
    const { state, removed } = withoutDemo(store.saved.at(-1)!);
    expect(removed).toBe(8);
    expect(state.forms.map((f) => f.id)).toEqual(["FI-9"]);
  });
});
