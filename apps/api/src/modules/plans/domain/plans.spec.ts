// ============================================================================
// IRIS — règles du registre des plans (domaine pur)
// ============================================================================

import {
  PLAN_LIMITS,
  PlanNotFoundError,
  PlanStateError,
  PlanValidationError,
  TRANSITIONS,
  createPlan,
  editPlan,
  emptyPlansState,
  planLabel,
  removePlan,
  restorePlansState,
  setPlanStatus,
  setPlanTriggered,
  type PlanInput,
  type PlansState,
} from "@/modules/plans/domain/plans";

const tazi = { username: "m.tazi", name: "Lt-Col. A. Tazi" };
const alaoui = { username: "m.alaoui", name: "Gén. R. Alaoui" };
const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();
const contenu: PlanInput = { name: "Plan Inondation — Ourika", type: "Risque", zone: "Marrakech-Safi", version: "v1.0" };

function inscrit(status?: string): PlansState {
  return createPlan(emptyPlansState(), { ...contenu, ...(status ? { status } : {}) }, tazi, at(0), "PL-001");
}

describe("Registre des plans — inscription", () => {
  it("inscrit un plan en brouillon par défaut, avec sa création dans l'historique", () => {
    const s = inscrit();
    expect(s.items[0]).toMatchObject({ id: "PL-001", ...contenu, note: "", status: "draft", triggered: null, updatedAt: at(0) });
    expect(s.items[0].history).toEqual([{ kind: "created", at: at(0), by: "m.tazi", byName: "Lt-Col. A. Tazi", status: "draft", version: "v1.0" }]);
  });

  it("un plan déjà approuvé s'inscrit en vigueur ; pas expiré", () => {
    expect(inscrit("active").items[0].status).toBe("active");
    expect(inscrit("review").items[0].status).toBe("review");
    expect(() => inscrit("expired")).toThrow(PlanValidationError);
    expect(() => inscrit("ouvert")).toThrow(PlanValidationError);
  });

  it("nettoie le texte et refuse un champ vide ou trop long", () => {
    const s = createPlan(emptyPlansState(), { name: "  Plan   NRBC ", type: " Risque", zone: "Casablanca ", version: " v2 ", note: "a\n\n\n\nb" }, tazi, at(0), "PL-001");
    expect(s.items[0]).toMatchObject({ name: "Plan NRBC", type: "Risque", zone: "Casablanca", version: "v2", note: "a\n\nb" });
    for (const champ of ["name", "type", "zone", "version"] as const) {
      expect(() => createPlan(emptyPlansState(), { ...contenu, [champ]: "   " }, tazi, at(0), "PL-001")).toThrow(PlanValidationError);
    }
    expect(() => createPlan(emptyPlansState(), { ...contenu, version: "v".repeat(PLAN_LIMITS.versionChars + 1) }, tazi, at(0), "PL-001")).toThrow(PlanValidationError);
    expect(() => createPlan(emptyPlansState(), { ...contenu, note: "n".repeat(PLAN_LIMITS.noteChars + 1) }, tazi, at(0), "PL-001")).toThrow(PlanValidationError);
  });
});

describe("Registre des plans — contenu", () => {
  it("se modifie en brouillon et en révision ; l'historique nomme les champs changés", () => {
    const s = editPlan(inscrit(), "PL-001", { ...contenu, version: "v1.1", note: "Pilote : Protection civile." }, tazi, at(5));
    expect(s.items[0]).toMatchObject({ version: "v1.1", note: "Pilote : Protection civile.", updatedAt: at(5) });
    expect(s.items[0].history[1]).toEqual({ kind: "edited", at: at(5), by: "m.tazi", byName: "Lt-Col. A. Tazi", fields: ["version", "note"], version: "v1.1" });
    const r = editPlan(inscrit("review"), "PL-001", { ...contenu, zone: "Al Haouz" }, tazi, at(5));
    expect(r.items[0].history[1]).toMatchObject({ kind: "edited", fields: ["zone"] });
    expect(r.items[0].history[1]).not.toHaveProperty("version");
  });

  it("rien de changé : le même état, rien à inscrire", () => {
    const s = inscrit();
    expect(editPlan(s, "PL-001", { ...contenu, name: ` ${contenu.name} ` }, tazi, at(5))).toBe(s);
  });

  it("une version en vigueur ou expirée est figée", () => {
    expect(() => editPlan(inscrit("active"), "PL-001", { ...contenu, version: "v2" }, tazi, at(5))).toThrow(PlanStateError);
    const expiré = setPlanStatus(inscrit("active"), "PL-001", "expired", tazi, at(5));
    expect(() => editPlan(expiré, "PL-001", { ...contenu, version: "v2" }, tazi, at(6))).toThrow(PlanStateError);
    expect(() => editPlan(inscrit(), "PL-404", contenu, tazi, at(5))).toThrow(PlanNotFoundError);
  });
});

describe("Registre des plans — cycle de vie", () => {
  it("suit les passages permis : brouillon → révision → en vigueur → révision → en vigueur → expiré → brouillon", () => {
    let s = inscrit();
    for (const [i, to] of (["review", "active", "review", "active", "expired", "draft"] as const).entries()) {
      s = setPlanStatus(s, "PL-001", to, alaoui, at(i + 1));
      expect(s.items[0].status).toBe(to);
    }
    expect(s.items[0].history.map((e) => e.status)).toEqual(["draft", "review", "active", "review", "active", "expired", "draft"]);
  });

  it("refuse un passage absent de la table, et le même état", () => {
    expect(() => setPlanStatus(inscrit(), "PL-001", "active", tazi, at(1))).toThrow(PlanStateError);
    expect(() => setPlanStatus(inscrit(), "PL-001", "expired", tazi, at(1))).toThrow(PlanStateError);
    expect(() => setPlanStatus(inscrit(), "PL-001", "draft", tazi, at(1))).toThrow(PlanStateError);
    expect(() => setPlanStatus(inscrit(), "PL-001", "abandonné", tazi, at(1))).toThrow(PlanValidationError);
    // Chaque état a au moins une sortie, et aucune ne boucle sur lui-même.
    for (const [from, tos] of Object.entries(TRANSITIONS)) {
      expect(tos.length).toBeGreaterThan(0);
      expect(tos).not.toContain(from);
    }
  });
});

describe("Registre des plans — déclenchement", () => {
  it("seul un plan en vigueur se déclenche ; il se lève ensuite", () => {
    expect(() => setPlanTriggered(inscrit(), "PL-001", true, alaoui, at(1))).toThrow(PlanStateError);
    const on = setPlanTriggered(inscrit("active"), "PL-001", true, alaoui, at(1));
    expect(on.items[0].triggered).toEqual({ since: at(1), by: "m.alaoui", byName: "Gén. R. Alaoui" });
    expect(() => setPlanTriggered(on, "PL-001", true, alaoui, at(2))).toThrow(PlanStateError);
    const off = setPlanTriggered(on, "PL-001", false, tazi, at(3));
    expect(off.items[0].triggered).toBeNull();
    expect(off.items[0].history.map((e) => e.kind)).toEqual(["created", "triggered", "stood_down"]);
    expect(() => setPlanTriggered(off, "PL-001", false, tazi, at(4))).toThrow(PlanStateError);
  });

  it("un plan déclenché ne change pas d'état et ne se retire pas", () => {
    const on = setPlanTriggered(inscrit("active"), "PL-001", true, alaoui, at(1));
    expect(() => setPlanStatus(on, "PL-001", "review", tazi, at(2))).toThrow(PlanStateError);
    expect(() => setPlanStatus(on, "PL-001", "expired", tazi, at(2))).toThrow(PlanStateError);
    expect(() => removePlan(on, "PL-001")).toThrow(PlanStateError);
    expect(removePlan(inscrit(), "PL-001").items).toEqual([]);
    expect(() => removePlan(inscrit(), "PL-002")).toThrow(PlanNotFoundError);
  });

  it("la main courante nomme le plan par sa référence et son nom", () => {
    expect(planLabel({ id: "PL-014", name: "ORSEC Séisme — Haut Atlas" })).toBe("PL-014 · ORSEC Séisme — Haut Atlas");
  });
});

describe("Registre des plans — historique et relecture", () => {
  it("garde la création en tête quand l'historique déborde", () => {
    let s = inscrit("active");
    for (let i = 0; i < PLAN_LIMITS.history + 5; i++) s = setPlanTriggered(s, "PL-001", i % 2 === 0, alaoui, at(i + 1));
    const h = s.items[0].history;
    expect(h).toHaveLength(PLAN_LIMITS.history);
    expect(h[0].kind).toBe("created");
    expect(h[h.length - 1].at).toBe(at(PLAN_LIMITS.history + 5));
  });

  it("relit un état enregistré, écarte l'illisible et ne fait jamais reculer le compteur", () => {
    const on = setPlanTriggered(inscrit("active"), "PL-001", true, alaoui, at(1));
    const raw = JSON.parse(JSON.stringify({
      seq: 3,
      items: [
        ...on.items,
        { id: "PL-040", name: "Sans état", status: "ouvert", updatedAt: at(0) },
        { id: "PL-041", name: "Brouillon déclenché", type: "Risque", zone: "Z", version: "v1", status: "draft", updatedAt: at(0), triggered: { since: at(0) }, history: [{ kind: "bizarre", at: at(0) }] },
        null,
      ],
    }));
    const s = restorePlansState(raw);
    expect(s.items.map((p) => p.id)).toEqual(["PL-001", "PL-041"]);
    expect(s.items[0]).toEqual(on.items[0]);
    // Un plan qui n'est pas en vigueur ne peut pas être resté déclenché.
    expect(s.items[1].triggered).toBeNull();
    expect(s.items[1].history).toEqual([]);
    expect(s.seq).toBe(41);
    expect(restorePlansState(null)).toEqual(emptyPlansState());
    expect(restorePlansState("n'importe quoi")).toEqual(emptyPlansState());
  });
});
