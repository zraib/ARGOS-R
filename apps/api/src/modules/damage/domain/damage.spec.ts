// ============================================================================
// IRIS — règles du relevé des dommages
// ============================================================================

import {
  DAMAGE_LIMITS,
  DamageNotFoundError,
  DamageStateError,
  DamageValidationError,
  emptyDamageState,
  openAssessment,
  reassess,
  relocate,
  removeAssessment,
  restoreDamageState,
  type DamageState,
} from "@/modules/damage/domain/damage";

const agent = { username: "m.terrain", name: "Sgt. H. Sebti" };
const t1 = "2026-12-15T08:00:00.000Z";
const t2 = "2026-12-15T11:30:00.000Z";
const site = { incidentId: "INC-2616", kind: "road", ll: [-7.94, 31.29] as [number, number] };

function withOne(): DamageState {
  return openAssessment(emptyDamageState(), { ...site, building: "  Pont   routier ", zone: "Oued Rheraya", grade: 3, habitability: "restricted", note: "Une voie." }, agent, t1, "EV-1");
}

describe("Relevé des dommages — ouvrir une fiche", () => {
  it("nettoie la saisie et date l'évaluation au nom du compte", () => {
    const s = withOne();
    expect(s.items).toEqual([
      {
        id: "EV-1",
        ...site,
        building: "Pont routier",
        zone: "Oued Rheraya",
        grade: 3,
        habitability: "restricted",
        displaced: 0,
        note: "Une voie.",
        at: t1,
        assessor: "m.terrain",
        assessorName: "Sgt. H. Sebti",
        history: [],
      },
    ]);
  });

  it("refuse un bâtiment ou un lieu vide, un grade hors échelle, une habitabilité inconnue", () => {
    const ok = { ...site, building: "École", zone: "Amizmiz", grade: 2, habitability: "ok" };
    const essai = (patch: object) => () => openAssessment(emptyDamageState(), { ...ok, ...patch }, agent, t1, "EV-1");
    expect(essai({ building: "   " })).toThrow(DamageValidationError);
    expect(essai({ zone: "" })).toThrow(DamageValidationError);
    expect(essai({ grade: 0 })).toThrow(DamageValidationError);
    expect(essai({ grade: 6 })).toThrow(DamageValidationError);
    expect(essai({ grade: 2.5 })).toThrow(DamageValidationError);
    expect(essai({ habitability: "maybe" })).toThrow(DamageValidationError);
    expect(essai({ building: "x".repeat(DAMAGE_LIMITS.buildingChars + 1) })).toThrow(DamageValidationError);
    expect(essai({ note: "x".repeat(DAMAGE_LIMITS.noteChars + 1) })).toThrow(DamageValidationError);
    for (const ll of [undefined, [], [-8], [-8, 95], ["-8", 31]]) expect(essai({ ll })).toThrow(/point sur la carte/);
    expect(essai({ incidentId: " " })).toThrow(/opération/);
    expect(essai({ kind: "maison" })).toThrow(DamageValidationError);
    expect(essai({ habitability: "no", displaced: -1 })).toThrow(DamageValidationError);
  });

  it("on ne reloge personne d'un lieu où l'on peut rester", () => {
    const base = { ...site, kind: "housing", building: "Maisons", zone: "Asni", grade: 2, displaced: 12 };
    expect(openAssessment(emptyDamageState(), { ...base, habitability: "ok" }, agent, t1, "EV-1").items[0].displaced).toBe(0);
    expect(openAssessment(emptyDamageState(), { ...base, habitability: "restricted" }, agent, t1, "EV-1").items[0].displaced).toBe(12);
  });

  it("un bâtiment détruit (grade 5) est forcément inhabitable", () => {
    const base = { ...site, building: "Habitat rural (pisé)", zone: "Douar Tnirt", grade: 5 };
    expect(() => openAssessment(emptyDamageState(), { ...base, habitability: "restricted" }, agent, t1, "EV-1")).toThrow(/grade 5/);
    expect(() => openAssessment(emptyDamageState(), { ...base, habitability: "ok" }, agent, t1, "EV-1")).toThrow(DamageValidationError);
    expect(openAssessment(emptyDamageState(), { ...base, habitability: "no" }, agent, t1, "EV-1").items).toHaveLength(1);
  });

  it("refuse une fiche de plus quand le registre est plein", () => {
    const one = withOne().items[0];
    const plein: DamageState = { items: Array.from({ length: DAMAGE_LIMITS.items }, (_, i) => ({ ...one, id: `EV-${i + 1}` })), seq: DAMAGE_LIMITS.items };
    expect(() => openAssessment(plein, { ...site, building: "École", zone: "Asni", grade: 1, habitability: "ok" }, agent, t1, "EV-0")).toThrow(DamageStateError);
  });
});

describe("Relevé des dommages — réévaluer, retirer", () => {
  it("la nouvelle évaluation prend la place, l'ancienne passe dans l'historique", () => {
    const chef = { username: "m.chef", name: "Cne. Y. El Amrani" };
    const s = reassess(withOne(), "EV-1", { grade: 4, habitability: "no", note: "Pile déchaussée après la réplique." }, chef, t2);
    const d = s.items[0];
    expect(d).toMatchObject({ grade: 4, habitability: "no", at: t2, assessor: "m.chef", assessorName: "Cne. Y. El Amrani", building: "Pont routier" });
    expect(d.history).toEqual([{ grade: 3, habitability: "restricted", displaced: 0, note: "Une voie.", at: t1, assessor: "m.terrain", assessorName: "Sgt. H. Sebti" }]);
  });

  it("corriger la fiche ne touche ni au constat ni à son historique", () => {
    const s = relocate(withOne(), "EV-1", { building: "Pont d'Imlil", ll: [-7.92, 31.14], incidentId: undefined });
    expect(s.items[0]).toMatchObject({ building: "Pont d'Imlil", ll: [-7.92, 31.14], incidentId: "INC-2616", zone: "Oued Rheraya", grade: 3, at: t1, history: [] });
    expect(() => relocate(withOne(), "EV-1", { zone: " " })).toThrow(DamageValidationError);
    expect(() => relocate(withOne(), "EV-9", { zone: "Asni" })).toThrow(DamageNotFoundError);
    // Une fiche ancienne, sans opération ni point, les demande tous les deux.
    const { incidentId: _i, ll: _l, ...old } = withOne().items[0];
    expect(() => relocate({ items: [old], seq: 1 }, "EV-1", { incidentId: "INC-2616" })).toThrow(/point/);
    expect(relocate({ items: [old], seq: 1 }, "EV-1", site).items[0]).toMatchObject(site);
  });

  it("revenir constater le même état est une réévaluation datée", () => {
    const s = reassess(withOne(), "EV-1", { grade: 3, habitability: "restricted" }, agent, t2);
    expect(s.items[0]).toMatchObject({ grade: 3, at: t2, note: "" });
    expect(s.items[0].history).toHaveLength(1);
  });

  it("l'historique garde les dernières évaluations dans sa limite", () => {
    let s = withOne();
    for (let i = 0; i < DAMAGE_LIMITS.history + 5; i++) {
      s = reassess(s, "EV-1", { grade: (i % 4) + 1, habitability: "restricted" }, agent, `2026-12-15T12:${String(i).padStart(2, "0")}:00.000Z`);
    }
    expect(s.items[0].history).toHaveLength(DAMAGE_LIMITS.history);
    expect(s.items[0].history.at(-1)?.at).toBe(`2026-12-15T12:${String(DAMAGE_LIMITS.history + 3).padStart(2, "0")}:00.000Z`);
  });

  it("une fiche inconnue : introuvable ; une saisie incohérente : refusée", () => {
    expect(() => reassess(withOne(), "EV-9", { grade: 2, habitability: "ok" }, agent, t2)).toThrow(DamageNotFoundError);
    expect(() => reassess(withOne(), "EV-1", { grade: 5, habitability: "ok" }, agent, t2)).toThrow(DamageValidationError);
    expect(() => removeAssessment(withOne(), "EV-9")).toThrow(DamageNotFoundError);
    expect(removeAssessment(withOne(), "EV-1").items).toEqual([]);
  });
});

describe("Relevé des dommages — relecture d'un état enregistré", () => {
  it("garde ce qui est lisible, écarte le reste, et ne réutilise jamais un identifiant", () => {
    const one = withOne().items[0];
    const s = restoreDamageState({
      items: [
        one,
        { ...one, id: "EV-40", seeded: true, history: [{ grade: 9 }, { ...one, history: undefined }] },
        { ...one, id: "EV-41", grade: 7 },
        { id: "EV-42", building: "", zone: "x", grade: 1, habitability: "ok", at: t1 },
        "n'importe quoi",
      ],
      seq: 12,
    });
    expect(s.items.map((d) => d.id)).toEqual(["EV-1", "EV-40"]);
    expect(s.items[1].seeded).toBe(true);
    expect(s.items[1].history).toHaveLength(1);
    expect(s.seq).toBe(40);
    expect(restoreDamageState(null)).toEqual(emptyDamageState());
    expect(restoreDamageState({ items: [], seq: 99 }).seq).toBe(99);
  });
});
