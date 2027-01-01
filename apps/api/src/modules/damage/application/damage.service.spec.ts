// ============================================================================
// IRIS — cas d'usage du relevé des dommages, avec des adaptateurs en mémoire
// ============================================================================

import { DamageService } from "@/modules/damage/application/damage.service";
import { DamageNotFoundError, DamageStateError, DamageValidationError, emptyDamageState, type DamageState } from "@/modules/damage/domain/damage";
import { demoDamageState, placedDemo, withoutDemo } from "@/modules/damage/infrastructure/demo-damage";
import type { DamageStore, DamageWork } from "@/modules/damage/ports/damage.ports";

class MemoryStore implements DamageStore {
  saved: DamageState[] = [];
  constructor(private initial: DamageState = emptyDamageState()) {}
  load(): DamageState {
    return this.initial;
  }
  save(state: DamageState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as DamageState);
  }
}

const rights = { canRecord: true, canReassess: true, canDelete: false };
const as = (username: string, sees: readonly string[] = ["INC-1", "INC-2"]) => ({ ...rights, username, reaches: (id: string) => sees.includes(id) });
const terrain = as("m.terrain");
const site = { incidentId: "INC-1", kind: "other", ll: [-8, 31] as [number, number] };

function setup(initial?: DamageState, housed = 0, works: DamageWork[] = []) {
  const store = new MemoryStore(initial);
  let events = 0;
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new DamageService(
    store,
    { nameOf: (u) => (u === "m.terrain" ? "Sgt. H. Sebti" : "") },
    { isOpen: (id) => id !== "INC-2" },
    { housedFrom: () => housed },
    { running: async () => works },
    { changed: () => void events++ },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, events: () => events };
}

describe("DamageService", () => {
  it("dit qui, dans une opération, n'a encore aucun abri ; supprimée, elle emporte ses fiches", () => {
    const douar = { ...site, kind: "housing", building: "Maisons", zone: "Tnirt", grade: 5, habitability: "no", displaced: 20 };
    const some = setup(undefined, 12);
    some.service.record(douar, terrain);
    expect(some.service.homeless("INC-1")).toEqual([{ id: "EV-1", label: "Maisons, Tnirt", people: 8 }]);
    expect(some.service.homeless("INC-2")).toEqual([]);
    const all = setup(undefined, 20);
    all.service.record(douar, terrain);
    expect(all.service.homeless("INC-1")).toEqual([]);
    expect([all.service.dropIncident("INC-2"), all.service.dropIncident("INC-1")]).toEqual([0, 1]);
    expect(all.service.view(terrain).assessments).toEqual([]);
  });

  it("chaque lieu dit où en est son dernier travail, et l'unité à qui la voit", async () => {
    const works: DamageWork[] = [
      { id: "BT-2", damageId: "EV-1", status: "inprogress", at: "2026-12-15T12:00:00Z", due: "2026-12-15T18:00:00Z", unitId: "U2" },
      { id: "BT-1", damageId: "EV-1", status: "verified", at: "2026-12-14T12:00:00Z", due: "2026-12-14T18:00:00Z", unitId: "U4" },
    ];
    const { service } = setup(undefined, 0, works);
    service.record({ ...site, kind: "road", building: "Pont", zone: "Asni", grade: 4, habitability: "no" }, terrain);
    service.record({ ...site, building: "École", zone: "Asni", grade: 2, habitability: "ok" }, terrain);
    const read = async (sees: boolean) => (await service.withRepairs(service.view(terrain), () => sees)).assessments.map((d) => d.repair);
    expect(await read(true)).toEqual([undefined, { id: "BT-2", status: "inprogress", at: "2026-12-15T12:00:00Z", due: "2026-12-15T18:00:00Z", unitId: "U2" }]);
    expect(await read(false)).toEqual([undefined, { id: "BT-2", status: "inprogress", at: "2026-12-15T12:00:00Z", due: "2026-12-15T18:00:00Z" }]);
  });

  it("un travail s'ouvre sur un lieu d'une opération en cours que le compte suit", () => {
    const { service } = setup();
    service.record({ ...site, building: "Pont", zone: "Asni", grade: 4, habitability: "no" }, terrain);
    expect(service.toRepair("EV-1", terrain)).toEqual({ incidentId: "INC-1" });
    expect(() => service.toRepair("EV-1", as("x", []))).toThrow(DamageNotFoundError);
    const closed = setup({ seq: 1, items: [{ ...service.view(terrain).assessments[0], incidentId: "INC-2" }] });
    expect(() => closed.service.toRepair("EV-1", terrain)).toThrow("on n'y ouvre plus de travail");
    const loose = setup({ seq: 1, items: [{ ...service.view(terrain).assessments[0], incidentId: "" }] });
    expect(() => loose.service.toRepair("EV-1", terrain)).toThrow("rattachée à aucune opération");
  });

  it("ouvre des fiches au nom du compte et à l'heure du serveur, la dernière évaluée d'abord", () => {
    const { service, store, events } = setup();
    service.record({ ...site, building: "École primaire", zone: "Amizmiz", grade: 3, habitability: "restricted" }, terrain);
    const v = service.record({ ...site, building: "Château d'eau", zone: "Amizmiz", grade: 1, habitability: "ok" }, as("m.inconnu"));
    expect(v.assessments.map((d) => [d.id, d.building, d.assessor, d.assessorName, d.at])).toEqual([
      ["EV-2", "Château d'eau", "m.inconnu", "m.inconnu", "2026-12-15T10:02:00.000Z"],
      ["EV-1", "École primaire", "m.terrain", "Sgt. H. Sebti", "2026-12-15T10:01:00.000Z"],
    ]);
    expect(v).toMatchObject(rights);
    expect(store.saved).toHaveLength(2);
    expect(store.saved[1].seq).toBe(2);
    expect(events()).toBe(2);
  });

  it("une fiche réévaluée remonte en tête ; une saisie refusée n'enregistre rien", () => {
    const { service, store, events } = setup();
    service.record({ ...site, building: "Pont routier", zone: "Oued Rheraya", grade: 3, habitability: "restricted" }, terrain);
    service.record({ ...site, building: "Mosquée", zone: "Talat N'Yaaqoub", grade: 2, habitability: "ok" }, terrain);
    const v = service.reassess("EV-1", { grade: 4, habitability: "no" }, terrain);
    expect(v.assessments.map((d) => d.id)).toEqual(["EV-1", "EV-2"]);
    expect(v.assessments[0].history).toHaveLength(1);
    expect(() => service.reassess("EV-1", { grade: 5, habitability: "restricted" }, terrain)).toThrow(DamageValidationError);
    expect(() => service.reassess("EV-7", { grade: 2, habitability: "ok" }, terrain)).toThrow(DamageNotFoundError);
    expect(store.saved).toHaveLength(3);
    expect(events()).toBe(3);
  });

  it("retirer une fiche ne libère pas son identifiant", () => {
    const { service } = setup();
    service.record({ ...site, building: "Dispensaire", zone: "Ouirgane", grade: 3, habitability: "restricted" }, terrain);
    expect(service.remove("EV-1", terrain).assessments).toEqual([]);
    const v = service.record({ ...site, building: "Dispensaire", zone: "Ouirgane", grade: 3, habitability: "restricted" }, terrain);
    expect(v.assessments[0].id).toBe("EV-2");
  });

  it("une fiche se lit avec son opération, et ne s'ouvre pas sur une opération close", () => {
    const { service } = setup();
    service.record({ ...site, building: "École", zone: "Asni", grade: 2, habitability: "ok" }, terrain);
    const ailleurs = as("m.autre", ["INC-3"]);
    expect(service.view(ailleurs).assessments).toEqual([]);
    expect(() => service.reassess("EV-1", { grade: 3, habitability: "ok" }, ailleurs)).toThrow(DamageNotFoundError);
    expect(() => service.relocate("EV-1", { zone: "Imlil" }, ailleurs)).toThrow(DamageNotFoundError);
    expect(() => service.record({ ...site, incidentId: "INC-2", building: "École", zone: "Asni", grade: 2, habitability: "ok" }, terrain)).toThrow(DamageStateError);
    expect(() => service.relocate("EV-1", { incidentId: "INC-2" }, terrain)).toThrow(DamageStateError);
    expect(service.relocate("EV-1", { zone: "Imlil", incidentId: "INC-1" }, terrain).assessments[0].zone).toBe("Imlil");
  });

  it("une démonstration semée avant le rattachement prend son opération et son point", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const demo = demoDamageState(now);
    const { incidentId: _i, ll: _l, ...old } = demo.items[0];
    const written = { ...demo.items[1], id: "EV-9000", seeded: undefined, incidentId: undefined };
    const placed = placedDemo({ ...demo, items: [{ ...old, kind: "other" }, written] }, now);
    expect(placed?.items[0]).toEqual(demo.items[0]);
    expect(placed?.items[1].incidentId).toBeUndefined();
    expect(placedDemo(demo, now)).toBeNull();
  });

  it("la démonstration est marquée, reprend la numérotation après elle, et sort d'un bloc", () => {
    const demo = demoDamageState(new Date("2026-12-15T10:00:00Z"));
    expect(demo.items.length).toBeGreaterThan(5);
    expect(demo.items.every((d) => d.seeded === true)).toBe(true);
    // Chaque fiche de démonstration respecte les règles d'une vraie saisie.
    expect(demo.items.filter((d) => d.grade === 5).every((d) => d.habitability === "no")).toBe(true);
    const { service } = setup(demo);
    const v = service.record({ ...site, building: "Habitat collectif", zone: "Asni", grade: 2, habitability: "ok" }, terrain);
    expect(v.assessments[0].id).toBe(`EV-${demo.seq + 1}`);
    // L'écran ne reçoit pas le marqueur.
    expect(v.assessments.some((d) => "seeded" in d)).toBe(false);
    const { state, removed } = withoutDemo({ ...demo, items: [...demo.items, { ...v.assessments[0] }] });
    expect(removed).toBe(demo.items.length);
    expect(state.items.map((d) => d.id)).toEqual([`EV-${demo.seq + 1}`]);
  });
});
