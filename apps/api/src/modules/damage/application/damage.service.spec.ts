// ============================================================================
// IRIS — cas d'usage du relevé des dommages, avec des adaptateurs en mémoire
// ============================================================================

import { DamageService } from "@/modules/damage/application/damage.service";
import { DamageNotFoundError, DamageValidationError, emptyDamageState, type DamageState } from "@/modules/damage/domain/damage";
import { demoDamageState, withoutDemo } from "@/modules/damage/infrastructure/demo-damage";
import type { DamageStore } from "@/modules/damage/ports/damage.ports";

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

function setup(initial?: DamageState) {
  const store = new MemoryStore(initial);
  let events = 0;
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new DamageService(
    store,
    { nameOf: (u) => (u === "m.terrain" ? "Sgt. H. Sebti" : "") },
    { changed: () => void events++ },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, events: () => events };
}

describe("DamageService", () => {
  it("ouvre des fiches au nom du compte et à l'heure du serveur, la dernière évaluée d'abord", () => {
    const { service, store, events } = setup();
    service.record({ building: "École primaire", zone: "Amizmiz", grade: 3, habitability: "restricted" }, "m.terrain", rights);
    const v = service.record({ building: "Château d'eau", zone: "Amizmiz", grade: 1, habitability: "ok" }, "m.inconnu", rights);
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
    service.record({ building: "Pont routier", zone: "Oued Rheraya", grade: 3, habitability: "restricted" }, "m.terrain", rights);
    service.record({ building: "Mosquée", zone: "Talat N'Yaaqoub", grade: 2, habitability: "ok" }, "m.terrain", rights);
    const v = service.reassess("EV-1", { grade: 4, habitability: "no" }, "m.terrain", rights);
    expect(v.assessments.map((d) => d.id)).toEqual(["EV-1", "EV-2"]);
    expect(v.assessments[0].history).toHaveLength(1);
    expect(() => service.reassess("EV-1", { grade: 5, habitability: "restricted" }, "m.terrain", rights)).toThrow(DamageValidationError);
    expect(() => service.reassess("EV-7", { grade: 2, habitability: "ok" }, "m.terrain", rights)).toThrow(DamageNotFoundError);
    expect(store.saved).toHaveLength(3);
    expect(events()).toBe(3);
  });

  it("retirer une fiche ne libère pas son identifiant", () => {
    const { service } = setup();
    service.record({ building: "Dispensaire", zone: "Ouirgane", grade: 3, habitability: "restricted" }, "m.terrain", rights);
    expect(service.remove("EV-1", rights).assessments).toEqual([]);
    const v = service.record({ building: "Dispensaire", zone: "Ouirgane", grade: 3, habitability: "restricted" }, "m.terrain", rights);
    expect(v.assessments[0].id).toBe("EV-2");
  });

  it("la démonstration est marquée, reprend la numérotation après elle, et sort d'un bloc", () => {
    const demo = demoDamageState(new Date("2026-12-15T10:00:00Z"));
    expect(demo.items.length).toBeGreaterThan(5);
    expect(demo.items.every((d) => d.seeded === true)).toBe(true);
    // Chaque fiche de démonstration respecte les règles d'une vraie saisie.
    expect(demo.items.filter((d) => d.grade === 5).every((d) => d.habitability === "no")).toBe(true);
    const { service } = setup(demo);
    const v = service.record({ building: "Habitat collectif", zone: "Asni", grade: 2, habitability: "ok" }, "m.terrain", rights);
    expect(v.assessments[0].id).toBe(`EV-${demo.seq + 1}`);
    // L'écran ne reçoit pas le marqueur.
    expect(v.assessments.some((d) => "seeded" in d)).toBe(false);
    const { state, removed } = withoutDemo({ ...demo, items: [...demo.items, { ...v.assessments[0] }] });
    expect(removed).toBe(demo.items.length);
    expect(state.items.map((d) => d.id)).toEqual([`EV-${demo.seq + 1}`]);
  });
});
