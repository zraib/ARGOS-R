import {
  ROSTER_LIMITS,
  RosterConflictError,
  RosterNotFoundError,
  RosterValidationError,
  addMember,
  addVehicle,
  compareMembers,
  compareVehicles,
  emptyRosterState,
  readMemberInput,
  readVehicleInput,
  removeMember,
  restoreRosterState,
  updateMember,
  updateVehicle,
  type RosterContext,
} from "@/modules/roster/domain/roster";

const NAMES: Record<string, string> = { U1: "1er Groupement d'Intervention", U2: "3e Bataillon du Génie", U4: "2e Groupe Logistique" };
const ctx = (at = "2026-12-15T08:00:00.000Z"): RosterContext => ({
  at,
  actor: { username: "cv.alaoui", name: "Cdt. H. Alaoui" },
  unitName: (id) => NAMES[id],
});

describe("Liste nominative et parc — saisie", () => {
  it("relit une personne : texte nettoyé, matricule en majuscules, champs absents laissés de côté", () => {
    expect(readMemberInput({ matricule: "  mle-1 ", nom: " Y.  El Amrani ", status: "rest" })).toEqual({ matricule: "MLE-1", nom: "Y. El Amrani", status: "rest" });
    expect(readMemberInput({ grade: null })).toEqual({ grade: "" });
    // Une unité vide ne mute personne.
    expect(readMemberInput({ unitId: " " })).toEqual({});
  });

  it("refuse une disponibilité, une catégorie ou un état inconnus, un texte trop long ou qui n'en est pas un", () => {
    expect(() => readMemberInput({ status: "away" })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ nom: 12 })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ matricule: "x".repeat(ROSTER_LIMITS.idChars + 1) })).toThrow(RosterValidationError);
    expect(() => readVehicleInput({ kind: "tank" })).toThrow(RosterValidationError);
    expect(() => readVehicleInput({ status: "lost" })).toThrow(RosterValidationError);
    expect(readVehicleInput({ plate: " 21-0147 a ", kind: "light" })).toEqual({ plate: "21-0147 A", kind: "light" });
  });
});

describe("Liste nominative — gestes", () => {
  it("inscrit une personne : matricule et nom requis, disponible par défaut, l'inscription à l'historique", () => {
    const s0 = emptyRosterState();
    expect(() => addMember(s0, "U2", { nom: "A" }, ctx())).toThrow(RosterValidationError);
    expect(() => addMember(s0, "U2", { matricule: "M-1" }, ctx())).toThrow(RosterValidationError);
    const { state, member } = addMember(s0, "U2", { matricule: "M-1", nom: "R. Rahmouni", grade: "Adj." }, ctx());
    expect(member).toMatchObject({ id: "PE-1", unitId: "U2", status: "available", grade: "Adj.", fonction: "", note: "" });
    expect(member.history).toEqual([{ kind: "added", at: "2026-12-15T08:00:00.000Z", by: "cv.alaoui", byName: "Cdt. H. Alaoui" }]);
    expect(state.memberSeq).toBe(1);
  });

  it("un matricule n'est porté qu'une fois dans la station, casse ignorée", () => {
    const { state } = addMember(emptyRosterState(), "U2", { matricule: "MLE-1", nom: "A" }, ctx());
    expect(() => addMember(state, "U4", { matricule: "mle-1", nom: "B" }, ctx())).toThrow(RosterConflictError);
    const two = addMember(state, "U4", { matricule: "MLE-2", nom: "B" }, ctx()).state;
    expect(() => updateMember(two, "PE-2", { matricule: "MLE-1" }, ctx())).toThrow(RosterConflictError);
  });

  it("une modification inscrit ses champs, la disponibilité à part, la mutation avec les noms des deux unités", () => {
    const { state } = addMember(emptyRosterState(), "U2", { matricule: "M-1", nom: "A" }, ctx());
    const { member } = updateMember(state, "PE-1", { fonction: "Sapeur", status: "deployed", unitId: "U4" }, ctx("2026-12-15T09:00:00.000Z"));
    expect(member).toMatchObject({ fonction: "Sapeur", status: "deployed", unitId: "U4", updatedAt: "2026-12-15T09:00:00.000Z" });
    expect(member.history.map((e) => e.kind)).toEqual(["added", "changed", "status", "transferred"]);
    expect(member.history[1].fields).toEqual(["fonction"]);
    expect(member.history[2]).toMatchObject({ from: "available", to: "deployed" });
    expect(member.history[3]).toMatchObject({ fromName: "3e Bataillon du Génie", toName: "2e Groupe Logistique" });
  });

  it("rien de changé : la même fiche, sans geste ; nom vidé, unité inconnue, fiche inconnue refusés", () => {
    const { state } = addMember(emptyRosterState(), "U2", { matricule: "M-1", nom: "A" }, ctx());
    const same = updateMember(state, "PE-1", { nom: "A", status: "available", unitId: "U2" }, ctx());
    expect(same.state).toBe(state);
    expect(() => updateMember(state, "PE-1", { nom: "" }, ctx())).toThrow(RosterValidationError);
    expect(() => updateMember(state, "PE-1", { unitId: "U9" }, ctx())).toThrow(RosterNotFoundError);
    expect(() => updateMember(state, "PE-9", { nom: "B" }, ctx())).toThrow(RosterNotFoundError);
    expect(() => removeMember(state, "PE-9")).toThrow(RosterNotFoundError);
    expect(removeMember(state, "PE-1").state.members).toEqual([]);
  });

  it("garde au plus la limite de gestes, toujours avec l'inscription en tête", () => {
    let state = addMember(emptyRosterState(), "U2", { matricule: "M-1", nom: "A" }, ctx()).state;
    for (let i = 0; i < 40; i++) {
      state = updateMember(state, "PE-1", { status: i % 2 === 0 ? "deployed" : "available" }, ctx(`2026-12-15T10:${String(i).padStart(2, "0")}:00.000Z`)).state;
    }
    const { history } = state.members[0];
    expect(history).toHaveLength(ROSTER_LIMITS.history);
    expect(history[0].kind).toBe("added");
    expect(history[history.length - 1].at).toBe("2026-12-15T10:39:00.000Z");
  });
});

describe("Parc de véhicules — gestes", () => {
  it("inscrit un véhicule : immatriculation et catégorie requises, unique dans la station", () => {
    const s0 = emptyRosterState();
    expect(() => addVehicle(s0, "U2", { kind: "truck" }, ctx())).toThrow(RosterValidationError);
    expect(() => addVehicle(s0, "U2", { plate: "21-1" }, ctx())).toThrow(RosterValidationError);
    const { state, vehicle } = addVehicle(s0, "U2", { plate: "21-1", kind: "truck", model: "Camion 6x6" }, ctx());
    expect(vehicle).toMatchObject({ id: "VH-1", unitId: "U2", status: "available", model: "Camion 6x6" });
    expect(() => addVehicle(state, "U4", { plate: "21-1", kind: "light" }, ctx())).toThrow(RosterConflictError);
  });

  it("change d'état et de parc avec leurs gestes", () => {
    const { state } = addVehicle(emptyRosterState(), "U2", { plate: "21-1", kind: "truck" }, ctx());
    const { vehicle } = updateVehicle(state, "VH-1", { status: "maintenance", note: "Vérin", unitId: "U1" }, ctx());
    expect(vehicle).toMatchObject({ status: "maintenance", note: "Vérin", unitId: "U1" });
    expect(vehicle.history.map((e) => e.kind)).toEqual(["added", "changed", "status", "transferred"]);
    expect(() => updateVehicle(state, "VH-1", { plate: "" }, ctx())).toThrow(RosterValidationError);
  });
});

describe("Liste nominative et parc — ordre et relecture", () => {
  it("les déployés et les engagés d'abord, puis par nom ou immatriculation", () => {
    let s = emptyRosterState();
    s = addMember(s, "U2", { matricule: "M-1", nom: "Zeroual" }, ctx()).state;
    s = addMember(s, "U2", { matricule: "M-2", nom: "Bennis", status: "rest" }, ctx()).state;
    s = addMember(s, "U2", { matricule: "M-3", nom: "Sebti", status: "deployed" }, ctx()).state;
    s = addMember(s, "U2", { matricule: "M-4", nom: "Amrani" }, ctx()).state;
    expect([...s.members].sort(compareMembers).map((m) => m.nom)).toEqual(["Sebti", "Amrani", "Zeroual", "Bennis"]);
    s = addVehicle(s, "U2", { plate: "B", kind: "truck", status: "out_of_service" }, ctx()).state;
    s = addVehicle(s, "U2", { plate: "C", kind: "truck" }, ctx()).state;
    s = addVehicle(s, "U2", { plate: "A", kind: "truck", status: "engaged" }, ctx()).state;
    expect([...s.vehicles].sort(compareVehicles).map((v) => v.plate)).toEqual(["A", "C", "B"]);
  });

  it("relit un état enregistré, écarte l'illisible et les doublons, reprend les numéros les plus hauts", () => {
    const at = "2026-12-01T00:00:00.000Z";
    const state = restoreRosterState({
      members: [
        { id: "PE-7", unitId: "U2", matricule: "M-1", nom: "A", status: "deployed", createdAt: at, history: [{ kind: "added", at }], seeded: true },
        { id: "PE-8", unitId: "U2", matricule: "m-1", nom: "Doublon", createdAt: at },
        { id: "X-1", unitId: "U2", matricule: "M-2", nom: "B", createdAt: at },
        { id: "PE-9", unitId: "U2", matricule: "M-3", nom: "C", status: "??", createdAt: at },
      ],
      vehicles: [{ id: "VH-3", unitId: "U4", plate: "21-1", kind: "?", createdAt: at }, { id: "VH-4", plate: "21-2", createdAt: at }],
      memberSeq: 2,
    });
    expect(state.members.map((m) => m.id)).toEqual(["PE-7", "PE-9"]);
    expect(state.members[0]).toMatchObject({ status: "deployed", seeded: true, updatedAt: at });
    expect(state.members[1].status).toBe("available");
    expect(state.vehicles).toHaveLength(1);
    expect(state.vehicles[0].kind).toBe("other");
    expect(state).toMatchObject({ memberSeq: 9, vehicleSeq: 3 });
    expect(restoreRosterState(null)).toEqual(emptyRosterState());
  });
});
