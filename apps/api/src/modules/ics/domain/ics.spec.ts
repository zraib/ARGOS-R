// ============================================================================
// IRIS — règles des formulaires ICS
// ============================================================================

import {
  ICS_KINDS,
  ICS_LIMITS,
  ICS_SECTIONS,
  IcsNotFoundError,
  IcsStateError,
  IcsValidationError,
  blankSections,
  createForm,
  editForm,
  emptyIcsState,
  formNumber,
  nextStatuses,
  removeForm,
  removeIncidentForms,
  restoreIcsState,
  setFormStatus,
  submitterOf,
  type IcsKind,
  type IcsState,
} from "@/modules/ics/domain/ics";

const redacteur = { username: "y.tazi", name: "Cne. Y. Tazi" };
const cos = { username: "k.benjelloun", name: "Col. K. Benjelloun" };
const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 7, min)).toISOString();

function ouvrir(state: IcsState = emptyIcsState(), kind: IcsKind = "202", incidentId = "INC-2616", n = state.seq + 1): IcsState {
  const next = createForm(state, { kind, incidentId, period: "J0 07:00 → 19:00", sections: { [ICS_SECTIONS[kind][0]]: "Écrit" } }, redacteur, at(n), `FI-${n}`);
  return { ...next, seq: n };
}

describe("Formulaires ICS — ouverture", () => {
  it("chaque nature a ses rubriques, sans doublon", () => {
    for (const kind of ICS_KINDS) {
      expect(ICS_SECTIONS[kind].length).toBeGreaterThan(0);
      expect(new Set(ICS_SECTIONS[kind]).size).toBe(ICS_SECTIONS[kind].length);
    }
  });

  it("ouvre en brouillon, toutes les rubriques présentes, au nom du compte", () => {
    const s = createForm(
      emptyIcsState(),
      { kind: "202", incidentId: " INC-2616 ", period: "  J0   07:00 → 19:00 ", sections: { objectives: "  1. Sauver\r\n\n\n\n2. Évacuer  " } },
      redacteur,
      at(0),
      "FI-1",
    );
    expect(s.forms[0]).toMatchObject({
      id: "FI-1",
      kind: "202",
      incidentId: "INC-2616",
      period: "J0 07:00 → 19:00",
      status: "draft",
      approved: null,
      createdAt: at(0),
      by: "y.tazi",
      byName: "Cne. Y. Tazi",
      updatedAt: at(0),
    });
    expect(s.forms[0].sections).toEqual({ objectives: "1. Sauver\n\n2. Évacuer", emphasis: "", weather: "", safety: "" });
    expect(s.forms[0].history).toEqual([{ kind: "created", at: at(0), by: "y.tazi", byName: "Cne. Y. Tazi", status: "draft" }]);
  });

  it("refuse une nature, un incident, une période ou une rubrique hors règle", () => {
    const s = emptyIcsState();
    expect(() => createForm(s, { kind: "999", incidentId: "INC-1" }, redacteur, at(0), "FI-1")).toThrow(IcsValidationError);
    expect(() => createForm(s, { kind: "201", incidentId: "  " }, redacteur, at(0), "FI-1")).toThrow(IcsValidationError);
    expect(() => createForm(s, { kind: "201", incidentId: "INC-1", period: "x".repeat(ICS_LIMITS.periodChars + 1) }, redacteur, at(0), "FI-1")).toThrow(
      IcsValidationError,
    );
    // Une rubrique d'une autre nature (« safety » est au 202, pas au 214).
    expect(() => createForm(s, { kind: "214", incidentId: "INC-1", sections: { safety: "x" } }, redacteur, at(0), "FI-1")).toThrow(/Rubrique inconnue/);
    expect(() => createForm(s, { kind: "214", incidentId: "INC-1", sections: { unit: 12 } }, redacteur, at(0), "FI-1")).toThrow(IcsValidationError);
    expect(() =>
      createForm(s, { kind: "214", incidentId: "INC-1", sections: { activities: "x".repeat(ICS_LIMITS.sectionChars + 1) } }, redacteur, at(0), "FI-1"),
    ).toThrow(IcsValidationError);
    expect(() => createForm(s, { kind: "214", incidentId: "INC-1", sections: ["x"] as unknown as Record<string, unknown> }, redacteur, at(0), "FI-1")).toThrow(
      IcsValidationError,
    );
  });
});

describe("Formulaires ICS — rédaction", () => {
  it("modifie la période et les rubriques données, et inscrit ce qui a changé", () => {
    const s = ouvrir();
    const next = editForm(s, "FI-1", { period: "J0 19:00 → J1 07:00", sections: { safety: "Casque obligatoire", weather: "" } }, cos, at(10));
    expect(next.forms[0]).toMatchObject({ period: "J0 19:00 → J1 07:00", updatedAt: at(10) });
    expect(next.forms[0].sections).toMatchObject({ safety: "Casque obligatoire", weather: "" });
    expect(next.forms[0].history.at(-1)).toEqual({ kind: "edited", at: at(10), by: "k.benjelloun", byName: "Col. K. Benjelloun", fields: ["period", "safety"] });
    // L'auteur du formulaire reste celui qui l'a ouvert.
    expect(next.forms[0].by).toBe("y.tazi");
  });

  it("rend le même état quand rien ne change (espaces de bord compris)", () => {
    const s = editForm(ouvrir(), "FI-1", { sections: { safety: "Casque" } }, redacteur, at(5));
    expect(editForm(s, "FI-1", { period: " J0 07:00 → 19:00 ", sections: { safety: " Casque " } }, redacteur, at(6))).toBe(s);
    expect(editForm(s, "FI-1", {}, redacteur, at(6))).toBe(s);
  });

  it("un formulaire approuvé est figé ; rouvert, il se modifie et perd son approbation", () => {
    let s = setFormStatus(ouvrir(), "FI-1", "review", redacteur, at(2));
    s = setFormStatus(s, "FI-1", "approved", cos, at(3));
    expect(s.forms[0]).toMatchObject({ status: "approved", approved: { at: at(3), by: "k.benjelloun", byName: "Col. K. Benjelloun" } });
    expect(() => editForm(s, "FI-1", { sections: { safety: "x" } }, cos, at(4))).toThrow(IcsStateError);
    s = setFormStatus(s, "FI-1", "review", cos, at(5));
    expect(s.forms[0]).toMatchObject({ status: "review", approved: null });
    s = editForm(s, "FI-1", { sections: { safety: "Corrigé" } }, cos, at(6));
    expect(s.forms[0].sections.safety).toBe("Corrigé");
  });

  it("s'approuve à deux : celui qui a soumis n'approuve pas, celui qui a rouvert non plus", () => {
    let s = setFormStatus(ouvrir(), "FI-1", "review", redacteur, at(2));
    expect(nextStatuses(s.forms[0], "Y.Tazi")).toEqual(["draft"]);
    expect(nextStatuses(s.forms[0], "k.benjelloun")).toEqual(["approved", "draft"]);
    expect(() => setFormStatus(s, "FI-1", "approved", redacteur, at(3))).toThrow(/un autre officier/);
    s = setFormStatus(s, "FI-1", "approved", cos, at(3));
    expect(submitterOf(s.forms[0])).toBeUndefined();
    s = setFormStatus(s, "FI-1", "review", cos, at(4));
    expect(() => setFormStatus(s, "FI-1", "approved", cos, at(5))).toThrow(IcsStateError);
    expect(setFormStatus(s, "FI-1", "approved", redacteur, at(5)).forms[0].approved?.by).toBe("y.tazi");
  });

  it("renvoyer ce qu'un autre a soumis se motive ; reprendre le sien, non", () => {
    const s = setFormStatus(ouvrir(), "FI-1", "review", redacteur, at(2));
    expect(() => setFormStatus(s, "FI-1", "draft", cos, at(3))).toThrow(/pourquoi/);
    expect(() => setFormStatus(s, "FI-1", "draft", cos, at(3), "x".repeat(ICS_LIMITS.noteChars + 1))).toThrow(IcsValidationError);
    expect(setFormStatus(s, "FI-1", "draft", cos, at(3), " Météo à  compléter ").forms[0].history.at(-1)).toMatchObject({ status: "draft", note: "Météo à compléter" });
    expect(setFormStatus(s, "FI-1", "draft", redacteur, at(3)).forms[0].history.at(-1)).not.toHaveProperty("note");
  });

  it("un formulaire sans rien d'écrit ne se soumet pas", () => {
    const vide = createForm(emptyIcsState(), { kind: "214", incidentId: "INC-1" }, redacteur, at(0), "FI-1");
    expect(nextStatuses(vide.forms[0], "y.tazi")).toEqual([]);
    expect(() => setFormStatus(vide, "FI-1", "review", redacteur, at(1))).toThrow(/au moins une rubrique/);
    const nomme = editForm(vide, "FI-1", { sections: { unit: "Cellule planification" } }, redacteur, at(1));
    expect(nextStatuses(nomme.forms[0], "y.tazi")).toEqual([]);
    expect(nextStatuses(editForm(nomme, "FI-1", { sections: { activities: "08:00 : relève" } }, redacteur, at(2)).forms[0], "y.tazi")).toEqual(["review"]);
  });

  it("ne suit que les passages permis", () => {
    const s = ouvrir();
    expect(() => setFormStatus(s, "FI-1", "approved", cos, at(1))).toThrow(/Passage impossible/);
    expect(() => setFormStatus(s, "FI-1", "draft", cos, at(1))).toThrow(/déjà/);
    expect(() => setFormStatus(s, "FI-1", "signed", cos, at(1))).toThrow(IcsValidationError);
    const revue = setFormStatus(s, "FI-1", "review", cos, at(1));
    expect(setFormStatus(revue, "FI-1", "draft", cos, at(2)).forms[0].status).toBe("draft");
    expect(() => setFormStatus(s, "FI-9", "review", cos, at(1))).toThrow(IcsNotFoundError);
  });

  it("l'historique garde la création en tête au-delà de sa limite", () => {
    let s = ouvrir();
    for (let i = 0; i < ICS_LIMITS.history + 5; i++) s = editForm(s, "FI-1", { sections: { safety: `v${i}` } }, redacteur, at(i + 1));
    const h = s.forms[0].history;
    expect(h).toHaveLength(ICS_LIMITS.history);
    expect(h[0].kind).toBe("created");
    expect(h.at(-1)).toMatchObject({ kind: "edited", fields: ["safety"] });
  });
});

describe("Formulaires ICS — retrait et incidents", () => {
  it("retire un formulaire ; un identifiant inconnu est introuvable", () => {
    const s = ouvrir(ouvrir());
    expect(removeForm(s, "FI-1").forms.map((f) => f.id)).toEqual(["FI-2"]);
    expect(() => removeForm(s, "FI-7")).toThrow(IcsNotFoundError);
  });

  it("un incident supprimé emporte ses formulaires, et eux seuls", () => {
    const s = ouvrir(ouvrir(ouvrir(), "201", "INC-2617"), "214", "INC-2616");
    const { state, removed } = removeIncidentForms(s, "INC-2616");
    expect(removed).toBe(2);
    expect(state.forms.map((f) => f.id)).toEqual(["FI-2"]);
    expect(removeIncidentForms(state, "INC-9").state).toBe(state);
  });
});

describe("Formulaires ICS — relecture d'un état enregistré", () => {
  it("garde ce qui est lisible, complète les rubriques, et ne fait jamais reculer le compteur", () => {
    const s = setFormStatus(setFormStatus(ouvrir(), "FI-1", "review", redacteur, at(1)), "FI-1", "approved", cos, at(2));
    const raw = JSON.parse(
      JSON.stringify({
        ...s,
        seq: 3,
        forms: [
          { ...s.forms[0], sections: { objectives: "A", inconnue: "B" }, seeded: true },
          { ...s.forms[0], id: "FI-1" },
          { ...s.forms[0], id: "FI-2", kind: "300" },
          { ...s.forms[0], id: "FI-5", incidentId: "" },
          { ...s.forms[0], id: "FI-6", status: "draft", approved: { at: at(2), by: "x", byName: "x" }, history: [{ kind: "??", at: at(1) }, ...s.forms[0].history] },
          "illisible",
        ],
      }),
    );
    const r = restoreIcsState(raw);
    expect(r.forms.map((f) => f.id)).toEqual(["FI-1", "FI-6"]);
    expect(r.forms[0]).toMatchObject({ seeded: true, approved: { by: "k.benjelloun" } });
    expect(r.forms[0].sections).toEqual({ ...blankSections("202"), objectives: "A" });
    // Un brouillon n'a pas d'approbation, et un geste illisible est écarté.
    expect(r.forms[1]).toMatchObject({ status: "draft", approved: null });
    expect(r.forms[1].history.map((e) => e.kind)).toEqual(["created", "status", "status"]);
    expect(r.seq).toBe(6);
    expect(restoreIcsState(null)).toEqual(emptyIcsState());
    expect(restoreIcsState({ forms: "x", seq: -3 })).toEqual(emptyIcsState());
  });

  it("lit le numéro d'un identifiant", () => {
    expect(formNumber("FI-42")).toBe(42);
    expect(formNumber("ICS-201")).toBe(0);
  });
});
