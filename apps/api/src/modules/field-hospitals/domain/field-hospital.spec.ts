// ============================================================================
// IRIS — hôpitaux de campagne : règles du domaine
// ============================================================================
import {
  FIELD_LIMITS,
  FieldConflictError,
  FieldNotFoundError,
  FieldValidationError,
  compareFieldHospitals,
  deployFieldHospital,
  emptyFieldState,
  readFieldInput,
  removeFieldHospital,
  restoreFieldState,
  updateFieldHospital,
  type FieldContext,
  type FieldState,
} from "@/modules/field-hospitals/domain/field-hospital";

const ctx = (at = "2026-12-15T08:00:00.000Z", username = "cv.alaoui", name = "Cdt. H. Alaoui"): FieldContext => ({ at, actor: { username, name } });
const deployCtx = (over: Partial<FieldContext> = {}) => ({ ...ctx(), ...over, defaultKind: "mil_field" as const });

function deployed(state: FieldState = emptyFieldState(), nom = "HMC Amizmiz", extra: Record<string, unknown> = {}) {
  return deployFieldHospital(state, "H4", readFieldInput({ nom, cap: 60, ll: [-8.25, 31.22], ...extra }), deployCtx());
}

describe("hôpitaux de campagne — domaine", () => {
  it("lit et nettoie une saisie ; refuse ce qui n'a pas de sens", () => {
    expect(readFieldInput({ nom: "  HMC   Asni ", cap: 40, ll: [-7.981234567, 31.25], note: " ok " })).toEqual({
      nom: "HMC Asni",
      cap: 40,
      ll: [-7.981235, 31.25],
      note: "ok",
    });
    expect(readFieldInput({})).toEqual({});
    expect(() => readFieldInput({ nom: "  " })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ cap: 0 })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ cap: 2.5 })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ occ: FIELD_LIMITS.maxBeds + 1 })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ ll: [200, 10] })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ ll: [1] })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ statut: "open" })).toThrow(FieldValidationError);
    expect(() => readFieldInput({ kind: "mil" })).toThrow(FieldValidationError);
  });

  it("déploie ouvert, au nom de l'auteur, avec le réseau de l'établissement par défaut", () => {
    const { state, hospital } = deployed();
    expect(hospital).toMatchObject({
      id: "FH-1",
      hid: "H4",
      nom: "HMC Amizmiz",
      kind: "mil_field",
      cap: 60,
      occ: 0,
      statut: "op",
      deployedAt: "2026-12-15T08:00:00.000Z",
      closedAt: null,
      reportedAt: "2026-12-15T08:00:00.000Z",
      reportedByName: "Cdt. H. Alaoui",
    });
    expect(hospital.history).toEqual([{ kind: "deployed", at: "2026-12-15T08:00:00.000Z", by: "cv.alaoui", byName: "Cdt. H. Alaoui" }]);
    expect(state.seq).toBe(1);
    expect(deployed(emptyFieldState(), "HCC Asni", { kind: "civ_field", statut: "partial" }).hospital).toMatchObject({ kind: "civ_field", statut: "partial" });
  });

  it("refuse un déploiement incomplet, replié, trop plein, ou d'un nom déjà porté", () => {
    const base = deployed().state;
    expect(() => deployFieldHospital(base, "H4", readFieldInput({ cap: 10, ll: [0, 0] }), deployCtx())).toThrow(FieldValidationError);
    expect(() => deployFieldHospital(base, "H4", readFieldInput({ nom: "X", ll: [0, 0] }), deployCtx())).toThrow(FieldValidationError);
    expect(() => deployFieldHospital(base, "H4", readFieldInput({ nom: "X", cap: 10 }), deployCtx())).toThrow(FieldValidationError);
    expect(() => deployed(base, "X", { statut: "closed" })).toThrow(FieldValidationError);
    expect(() => deployed(base, "X", { occ: 61 })).toThrow(FieldValidationError);
    expect(() => deployed(base, "hmc AMIZMIZ")).toThrow(FieldConflictError);
  });

  it("modifie les champs et l'état, signe la déclaration d'occupation, garde l'historique", () => {
    const { state } = deployed();
    const later = ctx("2026-12-15T10:00:00.000Z", "resp.h4", "Col. M. Sabri");
    const a = updateFieldHospital(state, "FH-1", readFieldInput({ cap: 80, note: "Bloc opératoire monté", occ: 30, statut: "partial" }), later);
    expect(a.hospital).toMatchObject({ cap: 80, occ: 30, statut: "partial", note: "Bloc opératoire monté", reportedAt: "2026-12-15T10:00:00.000Z", reportedByName: "Col. M. Sabri" });
    expect(a.hospital.history.map((e) => e.kind)).toEqual(["deployed", "changed", "status"]);
    expect(a.hospital.history[1].fields).toEqual(["cap", "note"]);
    expect(a.hospital.history[2]).toMatchObject({ from: "op", to: "partial", byName: "Col. M. Sabri" });

    // Une occupation redite telle quelle date la déclaration, sans geste à l'historique.
    const b = updateFieldHospital(a.state, "FH-1", readFieldInput({ occ: 30 }), ctx("2026-12-15T11:00:00.000Z"));
    expect(b.hospital.reportedAt).toBe("2026-12-15T11:00:00.000Z");
    expect(b.hospital.history).toHaveLength(3);

    // Rien qui change : l'état est rendu tel quel.
    const c = updateFieldHospital(b.state, "FH-1", readFieldInput({ cap: 80, statut: "partial" }), ctx());
    expect(c.state).toBe(b.state);

    expect(() => updateFieldHospital(b.state, "FH-1", readFieldInput({ cap: 20 }), ctx())).toThrow(FieldValidationError);
    expect(() => updateFieldHospital(b.state, "FH-9", readFieldInput({ cap: 20 }), ctx())).toThrow(FieldNotFoundError);
    const other = deployed(b.state, "HMC Talat").state;
    expect(() => updateFieldHospital(other, "FH-2", readFieldInput({ nom: "hmc amizmiz" }), ctx())).toThrow(FieldConflictError);
  });

  it("ne replie qu'un hôpital vide ; replié, il ne se modifie plus, mais se rouvre", () => {
    const { state } = deployed(emptyFieldState(), "HMC Amizmiz", { occ: 12 });
    expect(() => updateFieldHospital(state, "FH-1", readFieldInput({ statut: "closed" }), ctx())).toThrow(/Il reste 12 patients/);
    const closed = updateFieldHospital(state, "FH-1", readFieldInput({ occ: 0, statut: "closed" }), ctx("2026-12-16T08:00:00.000Z"));
    expect(closed.hospital).toMatchObject({ statut: "closed", closedAt: "2026-12-16T08:00:00.000Z", occ: 0 });
    expect(() => updateFieldHospital(closed.state, "FH-1", readFieldInput({ occ: 3 }), ctx())).toThrow(FieldConflictError);
    expect(() => updateFieldHospital(closed.state, "FH-1", readFieldInput({ statut: "closed" }), ctx())).toThrow(FieldConflictError);
    const reopened = updateFieldHospital(closed.state, "FH-1", readFieldInput({ statut: "partial" }), ctx("2026-12-17T08:00:00.000Z"));
    expect(reopened.hospital).toMatchObject({ statut: "partial", closedAt: null });
    expect(reopened.hospital.history.slice(-2).map((e) => `${e.from}→${e.to}`)).toEqual(["op→closed", "closed→partial"]);
  });

  it("une fiche de démonstration changée devient celle de l'opérateur ; l'historique garde le déploiement", () => {
    let { state } = deployed();
    state = { ...state, hospitals: state.hospitals.map((h) => ({ ...h, seeded: true })) };
    for (let i = 1; i <= FIELD_LIMITS.history + 5; i++) {
      state = updateFieldHospital(state, "FH-1", readFieldInput({ cap: 60 + i }), ctx()).state;
    }
    const h = state.hospitals[0];
    expect(h.seeded).toBeUndefined();
    expect(h.history).toHaveLength(FIELD_LIMITS.history);
    expect(h.history[0].kind).toBe("deployed");
  });

  it("retire une fiche, trie ouverts d'abord, relit un état enregistré sans ses entrées illisibles", () => {
    let state = deployed().state;
    state = deployed(state, "HCC Asni", { statut: "partial" }).state;
    state = deployed(state, "Ancien poste").state;
    state = updateFieldHospital(state, "FH-3", readFieldInput({ statut: "closed" }), ctx()).state;
    expect([...state.hospitals].sort(compareFieldHospitals).map((h) => h.nom)).toEqual(["HMC Amizmiz", "HCC Asni", "Ancien poste"]);
    expect(removeFieldHospital(state, "FH-2").hospitals.map((h) => h.id)).toEqual(["FH-1", "FH-3"]);
    expect(() => removeFieldHospital(state, "FH-9")).toThrow(FieldNotFoundError);

    const restored = restoreFieldState({ hospitals: [...state.hospitals, state.hospitals[0], { id: "X" }, null], seq: 1 });
    expect(restored.hospitals.map((h) => h.id)).toEqual(["FH-1", "FH-2", "FH-3"]);
    expect(restored.seq).toBe(3);
    expect(restoreFieldState(null)).toEqual(emptyFieldState());
  });
});
