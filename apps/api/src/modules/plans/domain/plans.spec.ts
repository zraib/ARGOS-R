// ============================================================================
// IRIS — règles du registre des plans (domaine pur)
// ============================================================================

import {
  PLAN_LIMITS,
  PlanNotFoundError,
  PlanStateError,
  PlanValidationError,
  TRANSITIONS,
  coversRegion,
  createPlan,
  editPlan,
  emptyPlansState,
  planLabel,
  removePlan,
  restorePlansState,
  setActionDone,
  setPlanStatus,
  standPlanDown,
  triggerPlan,
  type PlanInput,
  type PlansState,
} from "@/modules/plans/domain/plans";

const tazi = { username: "m.tazi", name: "Lt-Col. A. Tazi" };
const alaoui = { username: "m.alaoui", name: "Gén. R. Alaoui" };
const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();
const contenu: PlanInput = {
  name: "Plan Inondation — Ourika",
  hazards: ["flood", "rain"],
  national: false,
  regions: ["Marrakech-Safi"],
  version: "v1.0",
  actions: [
    { text: "Prévenir les douars", owner: "pco_operations", delay: 0 },
    { text: "Fermer la route de la vallée", owner: "pct_securite", delay: 30 },
  ],
};
const declenche = (s: PlansState, incidentId?: string) => triggerPlan(s, "PL-001", incidentId, alaoui, at(1));

function inscrit(status?: string): PlansState {
  return createPlan(emptyPlansState(), { ...contenu, ...(status ? { status } : {}) }, tazi, at(0), "PL-001");
}

describe("Registre des plans — inscription", () => {
  it("inscrit un plan en brouillon par défaut, avec sa création dans l'historique", () => {
    const s = inscrit();
    expect(s.items[0]).toMatchObject({ id: "PL-001", ...contenu, place: "", reviewBy: null, note: "", status: "draft", triggered: null, updatedAt: at(0) });
    expect(s.items[0].history).toEqual([{ kind: "created", at: at(0), by: "m.tazi", byName: "Lt-Col. A. Tazi", status: "draft", version: "v1.0" }]);
  });

  it("un plan déjà approuvé s'inscrit en vigueur ; pas expiré", () => {
    expect(inscrit("active").items[0].status).toBe("active");
    expect(inscrit("review").items[0].status).toBe("review");
    expect(() => inscrit("expired")).toThrow(PlanValidationError);
    expect(() => inscrit("ouvert")).toThrow(PlanValidationError);
  });

  it("nettoie le texte, range aléas et régions, numérote les actions", () => {
    const s = createPlan(
      emptyPlansState(),
      { name: "  Plan   NRBC ", hazards: ["fire", "nrbc", "fire"], national: false, regions: ["Souss-Massa", "Casablanca-Settat"], place: " Port ", version: " v2 ", note: "a\n\n\n\nb", reviewBy: "2027-06-30", actions: [{ text: " Isoler  le quai ", owner: "pct_securite", delay: 5 }] },
      tazi, at(0), "PL-001",
    );
    expect(s.items[0]).toMatchObject({
      name: "Plan NRBC", hazards: ["fire", "nrbc"], regions: ["Casablanca-Settat", "Souss-Massa"], place: "Port", version: "v2", note: "a\n\nb", reviewBy: "2027-06-30",
      actions: [{ id: "A-1", text: "Isoler le quai", owner: "pct_securite", delay: 5 }],
    });
  });

  it("refuse ce qui ne tient pas : champ vide ou trop long, aléa ou région inconnus, territoire absent, action sans fonction", () => {
    const refuse = (patch: Partial<PlanInput>) => expect(() => createPlan(emptyPlansState(), { ...contenu, ...patch }, tazi, at(0), "PL-001")).toThrow(PlanValidationError);
    refuse({ name: "   " });
    refuse({ version: "   " });
    refuse({ version: "v".repeat(PLAN_LIMITS.versionChars + 1) });
    refuse({ note: "n".repeat(PLAN_LIMITS.noteChars + 1) });
    refuse({ hazards: ["météorite"] });
    refuse({ regions: ["Atlantide"] });
    refuse({ regions: [] });
    refuse({ reviewBy: "2027-02-31" });
    refuse({ actions: [{ text: " ", owner: "coia", delay: 0 }] });
    refuse({ actions: [{ text: "Agir", owner: "resp_unit", delay: 0 }] });
    refuse({ actions: [{ text: "Agir", owner: "coia", delay: -1 }] });
    refuse({ actions: Array.from({ length: PLAN_LIMITS.actions + 1 }, () => ({ text: "Agir", owner: "coia", delay: 0 })) });
  });

  it("un plan national ne garde pas de région : il les couvre toutes", () => {
    const [p] = createPlan(emptyPlansState(), { ...contenu, national: true }, tazi, at(0), "PL-001").items;
    expect(p).toMatchObject({ national: true, regions: [] });
    expect(coversRegion(p, "L'Oriental")).toBe(true);
    expect(coversRegion(inscrit().items[0], "L'Oriental")).toBe(false);
  });

  it("sans action, un plan s'écrit mais n'entre pas en vigueur : le déclencher ne ferait rien", () => {
    const vide = { ...contenu, actions: [] };
    expect(() => createPlan(emptyPlansState(), { ...vide, status: "active" }, tazi, at(0), "PL-001")).toThrow(PlanStateError);
    const s = createPlan(emptyPlansState(), { ...vide, status: "review" }, tazi, at(0), "PL-001");
    expect(() => setPlanStatus(s, "PL-001", "active", tazi, at(1))).toThrow(/sans action/);
    expect(setPlanStatus(editPlan(s, "PL-001", contenu, tazi, at(1)), "PL-001", "active", tazi, at(2)).items[0].status).toBe("active");
  });
});

describe("Registre des plans — contenu", () => {
  it("se modifie en brouillon et en révision ; l'historique nomme les champs changés", () => {
    const s = editPlan(inscrit(), "PL-001", { ...contenu, version: "v1.1", note: "Pilote : Protection civile." }, tazi, at(5));
    expect(s.items[0]).toMatchObject({ version: "v1.1", note: "Pilote : Protection civile.", updatedAt: at(5) });
    expect(s.items[0].history[1]).toEqual({ kind: "edited", at: at(5), by: "m.tazi", byName: "Lt-Col. A. Tazi", fields: ["version", "note"], version: "v1.1" });
    const r = editPlan(inscrit("review"), "PL-001", { ...contenu, place: "Al Haouz" }, tazi, at(5));
    expect(r.items[0].history[1]).toMatchObject({ kind: "edited", fields: ["scope"] });
    expect(r.items[0].history[1]).not.toHaveProperty("version");
  });

  it("une action gardée garde sa référence, une nouvelle en reçoit une autre", () => {
    const [un, deux] = inscrit().items[0].actions;
    const s = editPlan(inscrit(), "PL-001", { ...contenu, actions: [deux, { text: "Ouvrir les abris", owner: "pco_logistique", delay: 90 }] }, tazi, at(5));
    expect(s.items[0].actions.map((a) => a.id)).toEqual(["A-2", "A-3"]);
    expect(s.items[0].history[1]).toMatchObject({ fields: ["actions"] });
    expect(un.id).toBe("A-1");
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
  it("seul un plan en vigueur se déclenche ; il se lève ensuite, et l'historique dit ce qui a été fait", () => {
    expect(() => declenche(inscrit())).toThrow(PlanStateError);
    const on = declenche(inscrit("active"), "INC-1");
    expect(on.items[0].triggered).toEqual({ since: at(1), by: "m.alaoui", byName: "Gén. R. Alaoui", incidentId: "INC-1", done: [] });
    expect(() => declenche(on)).toThrow(PlanStateError);
    const fait = setActionDone(on, "PL-001", "A-2", true, tazi, at(2));
    const off = standPlanDown(fait, "PL-001", tazi, at(3));
    expect(off.items[0].triggered).toBeNull();
    expect(off.items[0].history.map((e) => e.kind)).toEqual(["created", "triggered", "stood_down"]);
    expect(off.items[0].history[2]).toMatchObject({ done: 1, total: 2 });
    expect(() => standPlanDown(off, "PL-001", tazi, at(4))).toThrow(PlanStateError);
  });

  it("une action se coche une fois, se décoche si c'était une erreur, et pas hors d'un déclenchement", () => {
    expect(() => setActionDone(inscrit("active"), "PL-001", "A-1", true, tazi, at(2))).toThrow(PlanStateError);
    const on = setActionDone(declenche(inscrit("active")), "PL-001", "A-1", true, tazi, at(2));
    expect(on.items[0].triggered!.done).toEqual([{ id: "A-1", at: at(2), by: "m.tazi", byName: "Lt-Col. A. Tazi" }]);
    expect(() => setActionDone(on, "PL-001", "A-1", true, tazi, at(3))).toThrow(PlanStateError);
    expect(() => setActionDone(on, "PL-001", "A-9", true, tazi, at(3))).toThrow(PlanNotFoundError);
    const off = setActionDone(on, "PL-001", "A-1", false, tazi, at(3));
    expect(off.items[0].triggered!.done).toEqual([]);
    expect(() => setActionDone(off, "PL-001", "A-1", false, tazi, at(4))).toThrow(PlanStateError);
  });

  it("un plan déclenché ne change pas d'état et ne se retire pas", () => {
    const on = declenche(inscrit("active"));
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
    for (let i = 0; i < PLAN_LIMITS.history + 5; i++) s = i % 2 === 0 ? triggerPlan(s, "PL-001", undefined, alaoui, at(i + 1)) : standPlanDown(s, "PL-001", alaoui, at(i + 1));
    const h = s.items[0].history;
    expect(h).toHaveLength(PLAN_LIMITS.history);
    expect(h[0].kind).toBe("created");
    expect(h[h.length - 1].at).toBe(at(PLAN_LIMITS.history + 5));
  });

  it("relit un état enregistré, écarte l'illisible et ne fait jamais reculer le compteur", () => {
    const on = setActionDone(declenche(inscrit("active"), "INC-1"), "PL-001", "A-1", true, tazi, at(2));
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

  it("un plan d'avant l'ADR 0084 garde tout son texte : aléas et régions lus dans ses mots, le reste en lieu et en note", () => {
    const vieux = (patch: object) => restorePlansState({ items: [{ id: "PL-001", name: "Plan Inondation", type: "Risque", zone: "Marrakech-Safi", version: "v1", note: "Pilote : X", status: "active", updatedAt: at(0), triggered: { since: at(0), by: "a", byName: "A" }, history: [{ kind: "edited", at: at(0), by: "a", byName: "A", fields: ["type", "zone"] }], ...patch }] }).items[0];
    expect(vieux({})).toMatchObject({ hazards: ["flood", "rain"], national: false, regions: ["Marrakech-Safi"], place: "", note: "Pilote : X\nFamille : Risque.", actions: [], triggered: { done: [] } });
    expect(vieux({}).history[0].fields).toEqual(["hazards", "scope"]);
    expect(vieux({ zone: "National" })).toMatchObject({ national: true, regions: [], place: "" });
    // Un lieu que le référentiel ne connaît pas reste écrit, et ne couvre rien tant qu'on ne l'a pas précisé.
    const flou = vieux({ zone: "Haute vallée" });
    expect(flou).toMatchObject({ national: false, regions: [], place: "Haute vallée" });
    expect(coversRegion(flou, "Marrakech-Safi")).toBe(false);
    // Relire deux fois ne change rien.
    expect(restorePlansState({ items: [flou] }).items[0]).toEqual(flou);
  });
});
