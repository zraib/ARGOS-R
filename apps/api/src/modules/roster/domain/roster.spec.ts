import {
  ROSTER_LIMITS,
  RosterConflictError,
  RosterNotFoundError,
  RosterValidationError,
  addMember,
  addVehicle,
  attachEngagement,
  compareMembers,
  compareVehicles,
  emptyRosterState,
  engageCards,
  engageable,
  maskCard,
  readMemberInput,
  readVehicleInput,
  releaseCard,
  removeMember,
  removeVehicle,
  restoreRosterState,
  updateMember,
  updateVehicle,
  type CardEngagement,
  type HolderKind,
  type RosterContext,
} from "@/modules/roster/domain/roster";

const NAMES: Record<HolderKind, Record<string, string>> = {
  unit: { U1: "1er Groupement d'Intervention", U2: "3e Bataillon du Génie", U4: "2e Groupe Logistique" },
  hospital: { H4: "CHP Al Haouz", H5: "CHP Taroudant" },
  field_hospital: { "FH-1": "HMC Amizmiz" },
  shelter: { "AB-01": "Abri Amizmiz" },
  morgue: { M2: "Morgue CHU Marrakech" },
};
const ctx = (at = "2026-12-15T08:00:00.000Z"): RosterContext => ({
  at,
  actor: { username: "cv.alaoui", name: "Cdt. H. Alaoui" },
  holderName: (kind, id) => NAMES[kind][id],
});
const engagement = (n = 1): CardEngagement => ({
  engagementId: `AF-${n}`,
  incidentId: "INC-2616",
  incidentLabel: "INC-2616 · Séisme Al Haouz",
  mission: "Recherche et sauvetage",
  since: "2026-12-15T09:00:00.000Z",
  by: "op.benali",
  byName: "Cdt. Benali",
});

describe("Liste nominative et parc — saisie", () => {
  it("relit une personne : texte nettoyé, matricule en majuscules, champs absents laissés de côté", () => {
    expect(readMemberInput({ matricule: "  mle-1 ", nom: " Y.  El Amrani ", status: "rest" })).toEqual({ matricule: "MLE-1", nom: "Y. El Amrani", status: "rest" });
    expect(readMemberInput({ grade: null })).toEqual({ grade: "" });
    // Une entité vide ne mute personne.
    expect(readMemberInput({ holderId: " " })).toEqual({});
    expect(readMemberInput({ skills: [" Triage  START ", "triage start", "", "Désincarcération"], phone: " +212 (0)5-24.41 " })).toEqual({
      skills: ["Triage START", "Désincarcération"],
      phone: "+212 (0)5-24.41",
    });
  });

  it("refuse une disponibilité, une catégorie ou un état inconnus, un texte trop long ou qui n'en est pas un", () => {
    expect(() => readMemberInput({ status: "away" })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ nom: 12 })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ matricule: "x".repeat(ROSTER_LIMITS.idChars + 1) })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ category: "pilot" })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ phone: "06 12 ab" })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ skills: "Triage" })).toThrow(RosterValidationError);
    expect(() => readMemberInput({ skills: Array.from({ length: ROSTER_LIMITS.skills + 1 }, (_, i) => `S${i}`) })).toThrow(RosterValidationError);
    expect(() => readVehicleInput({ kind: "tank" })).toThrow(RosterValidationError);
    expect(() => readVehicleInput({ status: "lost" })).toThrow(RosterValidationError);
    expect(readVehicleInput({ plate: " 21-0147 a ", kind: "light" })).toEqual({ plate: "21-0147 A", kind: "light" });
  });
});

describe("Liste nominative — gestes", () => {
  it("inscrit une personne : matricule et nom requis, disponible par défaut, l'inscription à l'historique", () => {
    const s0 = emptyRosterState();
    expect(() => addMember(s0, "unit", "U2", { nom: "A" }, ctx())).toThrow(RosterValidationError);
    expect(() => addMember(s0, "unit", "U2", { matricule: "M-1" }, ctx())).toThrow(RosterValidationError);
    const { state, member } = addMember(s0, "unit", "U2", { matricule: "M-1", nom: "R. Rahmouni", grade: "Adj." }, ctx());
    expect(member).toMatchObject({ id: "PE-1", holderKind: "unit", holderId: "U2", status: "available", grade: "Adj.", category: "rescue", skills: [], phone: "", fonction: "", note: "", engagement: null });
    expect(member.history).toEqual([{ kind: "added", at: "2026-12-15T08:00:00.000Z", by: "cv.alaoui", byName: "Cdt. H. Alaoui" }]);
    expect(state.memberSeq).toBe(1);
  });

  it("un matricule n'est porté qu'une fois dans la station, casse ignorée", () => {
    const { state } = addMember(emptyRosterState(), "unit", "U2", { matricule: "MLE-1", nom: "A" }, ctx());
    expect(() => addMember(state, "unit", "U4", { matricule: "mle-1", nom: "B" }, ctx())).toThrow(RosterConflictError);
    const two = addMember(state, "unit", "U4", { matricule: "MLE-2", nom: "B" }, ctx()).state;
    expect(() => updateMember(two, "PE-2", { matricule: "MLE-1" }, ctx())).toThrow(RosterConflictError);
  });

  it("une modification inscrit ses champs, la disponibilité à part, la mutation avec les noms des deux unités", () => {
    const { state } = addMember(emptyRosterState(), "unit", "U2", { matricule: "M-1", nom: "A" }, ctx());
    const { member } = updateMember(state, "PE-1", { fonction: "Sapeur", status: "deployed", holderId: "U4" }, ctx("2026-12-15T09:00:00.000Z"));
    expect(member).toMatchObject({ fonction: "Sapeur", status: "deployed", holderId: "U4", updatedAt: "2026-12-15T09:00:00.000Z" });
    expect(member.history.map((e) => e.kind)).toEqual(["added", "changed", "status", "transferred"]);
    expect(member.history[1].fields).toEqual(["fonction"]);
    expect(member.history[2]).toMatchObject({ from: "available", to: "deployed" });
    expect(member.history[3]).toMatchObject({ fromName: "3e Bataillon du Génie", toName: "2e Groupe Logistique" });
  });

  it("rien de changé : la même fiche, sans geste ; nom vidé, unité inconnue, fiche inconnue refusés", () => {
    const { state } = addMember(emptyRosterState(), "unit", "U2", { matricule: "M-1", nom: "A" }, ctx());
    const same = updateMember(state, "PE-1", { nom: "A", status: "available", holderId: "U2" }, ctx());
    expect(same.state).toBe(state);
    expect(() => updateMember(state, "PE-1", { nom: "" }, ctx())).toThrow(RosterValidationError);
    expect(() => updateMember(state, "PE-1", { holderId: "U9" }, ctx())).toThrow(RosterNotFoundError);
    expect(() => updateMember(state, "PE-9", { nom: "B" }, ctx())).toThrow(RosterNotFoundError);
    expect(() => removeMember(state, "PE-9")).toThrow(RosterNotFoundError);
    expect(removeMember(state, "PE-1").state.members).toEqual([]);
  });

  it("garde au plus la limite de gestes, toujours avec l'inscription en tête", () => {
    let state = addMember(emptyRosterState(), "unit", "U2", { matricule: "M-1", nom: "A" }, ctx()).state;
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
    expect(() => addVehicle(s0, "unit", "U2", { kind: "truck" }, ctx())).toThrow(RosterValidationError);
    expect(() => addVehicle(s0, "unit", "U2", { plate: "21-1" }, ctx())).toThrow(RosterValidationError);
    const { state, vehicle } = addVehicle(s0, "unit", "U2", { plate: "21-1", kind: "truck", model: "Camion 6x6" }, ctx());
    expect(vehicle).toMatchObject({ id: "VH-1", holderKind: "unit", holderId: "U2", status: "available", model: "Camion 6x6", engagement: null });
    expect(() => addVehicle(state, "unit", "U4", { plate: "21-1", kind: "light" }, ctx())).toThrow(RosterConflictError);
  });

  it("change d'état et de parc avec leurs gestes", () => {
    const { state } = addVehicle(emptyRosterState(), "unit", "U2", { plate: "21-1", kind: "truck" }, ctx());
    const { vehicle } = updateVehicle(state, "VH-1", { status: "maintenance", note: "Vérin", holderId: "U1" }, ctx());
    expect(vehicle).toMatchObject({ status: "maintenance", note: "Vérin", holderId: "U1" });
    expect(vehicle.history.map((e) => e.kind)).toEqual(["added", "changed", "status", "transferred"]);
    expect(() => updateVehicle(state, "VH-1", { plate: "" }, ctx())).toThrow(RosterValidationError);
  });
});

describe("Liste nominative et parc — ordre et relecture", () => {
  it("les déployés et les engagés d'abord, puis par nom ou immatriculation", () => {
    let s = emptyRosterState();
    s = addMember(s, "unit", "U2", { matricule: "M-1", nom: "Zeroual" }, ctx()).state;
    s = addMember(s, "unit", "U2", { matricule: "M-2", nom: "Bennis", status: "rest" }, ctx()).state;
    s = addMember(s, "unit", "U2", { matricule: "M-3", nom: "Sebti", status: "deployed" }, ctx()).state;
    s = addMember(s, "unit", "U2", { matricule: "M-4", nom: "Amrani" }, ctx()).state;
    expect([...s.members].sort(compareMembers).map((m) => m.nom)).toEqual(["Sebti", "Amrani", "Zeroual", "Bennis"]);
    s = addVehicle(s, "unit", "U2", { plate: "B", kind: "truck", status: "out_of_service" }, ctx()).state;
    s = addVehicle(s, "unit", "U2", { plate: "C", kind: "truck" }, ctx()).state;
    s = addVehicle(s, "unit", "U2", { plate: "A", kind: "truck", status: "engaged" }, ctx()).state;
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

describe("Fiches de toutes les entités (ADR 0032)", () => {
  it("la catégorie par défaut suit la nature de l'entité ; elle se choisit sinon", () => {
    let s = emptyRosterState();
    const a = addMember(s, "hospital", "H4", { matricule: "H-1", nom: "Dr S. Idrissi" }, ctx());
    expect(a.member).toMatchObject({ holderKind: "hospital", holderId: "H4", category: "paramedical" });
    s = a.state;
    expect(addMember(s, "hospital", "H4", { matricule: "H-2", nom: "Dr K. Tazi", category: "medical" }, ctx()).member.category).toBe("medical");
    expect(addMember(s, "shelter", "AB-01", { matricule: "S-1", nom: "N. Ouali" }, ctx()).member.category).toBe("support");
    expect(addMember(s, "morgue", "M2", { matricule: "F-1", nom: "Dr A. Kettani" }, ctx()).member.category).toBe("forensic");
  });

  it("une mutation reste dans la même nature d'entité (l'entité d'arrivée doit exister)", () => {
    const { state } = addMember(emptyRosterState(), "hospital", "H4", { matricule: "H-1", nom: "A" }, ctx());
    // « U2 » n'est pas un hôpital.
    expect(() => updateMember(state, "PE-1", { holderId: "U2" }, ctx())).toThrow(RosterNotFoundError);
    const moved = updateMember(state, "PE-1", { holderId: "H5" }, ctx()).member;
    expect(moved).toMatchObject({ holderKind: "hospital", holderId: "H5" });
    expect(moved.history[1]).toMatchObject({ kind: "transferred", fromName: "CHP Al Haouz", toName: "CHP Taroudant" });
  });
});

describe("Fiches engagées", () => {
  const base = () => {
    let s = emptyRosterState();
    s = addMember(s, "unit", "U2", { matricule: "M-1", nom: "Rahmouni" }, ctx()).state;
    s = addMember(s, "unit", "U2", { matricule: "M-2", nom: "Bennis", status: "rest" }, ctx()).state;
    s = addVehicle(s, "unit", "U2", { plate: "21-1", kind: "truck" }, ctx()).state;
    s = addVehicle(s, "unit", "U2", { plate: "21-2", kind: "truck", status: "maintenance" }, ctx()).state;
    return s;
  };

  it("dit pourquoi une fiche ne peut pas partir : inconnue, pas disponible, déjà engagée", () => {
    const s = base();
    expect(engageable(s, { kind: "person", id: "PE-1" })).toEqual({ ok: true });
    expect(engageable(s, { kind: "person", id: "PE-9" })).toMatchObject({ ok: false, missing: true });
    expect(engageable(s, { kind: "person", id: "PE-2" })).toMatchObject({ ok: false });
    expect(engageable(s, { kind: "vehicle", id: "VH-2" })).toMatchObject({ ok: false });
    const engaged = engageCards(s, [{ kind: "person", id: "PE-1", engagement: engagement() }], ctx());
    expect(engageable(engaged, { kind: "person", id: "PE-1" })).toMatchObject({ ok: false, reason: expect.stringContaining("INC-2616") });
  });

  it("engage tout le lot ou rien : déployé, engagé, inscrit à l'historique", () => {
    const s = base();
    expect(() =>
      engageCards(s, [
        { kind: "person", id: "PE-1", engagement: engagement(1) },
        { kind: "vehicle", id: "VH-2", engagement: engagement(2) },
      ], ctx()),
    ).toThrow(RosterConflictError);
    expect(() => engageCards(s, [{ kind: "vehicle", id: "VH-9", engagement: engagement(1) }], ctx())).toThrow(RosterNotFoundError);
    const next = engageCards(s, [
      { kind: "person", id: "PE-1", engagement: engagement(1) },
      { kind: "vehicle", id: "VH-1", engagement: engagement(2) },
    ], ctx());
    const m = next.members.find((x) => x.id === "PE-1")!;
    const v = next.vehicles.find((x) => x.id === "VH-1")!;
    expect(m).toMatchObject({ status: "deployed", engagement: { engagementId: "AF-1" } });
    expect(v).toMatchObject({ status: "engaged", engagement: { engagementId: "AF-2" } });
    expect(m.history.at(-1)).toMatchObject({ kind: "engaged", incidentId: "INC-2616", incidentLabel: "INC-2616 · Séisme Al Haouz" });
  });

  it("une fiche engagée ne change ni de disponibilité ni d'entité et ne se retire pas ; le reste se modifie", () => {
    const s = engageCards(base(), [
      { kind: "person", id: "PE-1", engagement: engagement(1) },
      { kind: "vehicle", id: "VH-1", engagement: engagement(2) },
    ], ctx());
    expect(() => updateMember(s, "PE-1", { status: "rest" }, ctx())).toThrow(RosterConflictError);
    expect(() => updateMember(s, "PE-1", { holderId: "U4" }, ctx())).toThrow(RosterConflictError);
    expect(() => removeMember(s, "PE-1")).toThrow(RosterConflictError);
    expect(() => updateVehicle(s, "VH-1", { status: "maintenance" }, ctx())).toThrow(RosterConflictError);
    expect(() => removeVehicle(s, "VH-1")).toThrow(RosterConflictError);
    expect(updateMember(s, "PE-1", { phone: "4101" }, ctx()).member.phone).toBe("4101");
  });

  it("la libération rend la fiche à l'état de retour choisi, pour cet engagement seulement", () => {
    const s = engageCards(base(), [
      { kind: "person", id: "PE-1", engagement: engagement(1) },
      { kind: "vehicle", id: "VH-1", engagement: engagement(2) },
    ], ctx());
    // Un autre numéro d'engagement ne libère rien.
    expect(releaseCard(s, { kind: "person", id: "PE-1" }, "AF-7", "rest", ctx())).toEqual(s);
    expect(() => releaseCard(s, { kind: "person", id: "PE-1" }, "AF-1", "maintenance", ctx())).toThrow(RosterValidationError);
    expect(() => releaseCard(s, { kind: "vehicle", id: "VH-1" }, "AF-2", "rest", ctx())).toThrow(RosterValidationError);
    const after = releaseCard(releaseCard(s, { kind: "person", id: "PE-1" }, "AF-1", "rest", ctx()), { kind: "vehicle", id: "VH-1" }, "AF-2", "maintenance", ctx());
    expect(after.members[0]).toMatchObject({ status: "rest", engagement: null });
    expect(after.members[0].history.at(-1)).toMatchObject({ kind: "released", from: "deployed", to: "rest", incidentId: "INC-2616" });
    expect(after.vehicles[0]).toMatchObject({ status: "maintenance", engagement: null });
  });

  it("l'engagement de démonstration s'inscrit sans geste à l'historique, et jamais par-dessus un autre", () => {
    const s = attachEngagement(base(), { kind: "person", id: "PE-2" }, engagement(1));
    expect(s.members[1]).toMatchObject({ status: "deployed", engagement: { engagementId: "AF-1" } });
    expect(s.members[1].history).toHaveLength(1);
    expect(attachEngagement(s, { kind: "person", id: "PE-2" }, engagement(5)).members[1].engagement?.engagementId).toBe("AF-1");
  });

  it("relit un état d'avant l'ADR 0032 (unités seules) et ne laisse pas une fiche engagée « disponible »", () => {
    const at = "2026-12-01T00:00:00.000Z";
    const state = restoreRosterState({
      members: [
        { id: "PE-1", unitId: "U2", matricule: "M-1", nom: "A", status: "available", createdAt: at, engagement: { ...engagement(3) } },
        { id: "PE-2", holderKind: "hospital", holderId: "H4", matricule: "M-2", nom: "B", category: "medical", skills: ["Réa", 4, "réa"], createdAt: at },
        { id: "PE-3", holderKind: "garage", holderId: "G1", matricule: "M-3", nom: "C", createdAt: at },
      ],
      vehicles: [{ id: "VH-1", unitId: "U4", plate: "21-1", kind: "truck", status: "available", createdAt: at, engagement: { engagementId: "bad" } }],
    });
    expect(state.members.map((m) => m.id)).toEqual(["PE-1", "PE-2"]);
    expect(state.members[0]).toMatchObject({ holderKind: "unit", holderId: "U2", status: "deployed", category: "rescue", engagement: { engagementId: "AF-3" } });
    expect(state.members[1]).toMatchObject({ holderKind: "hospital", category: "medical", skills: ["Réa"] });
    expect(state.vehicles[0]).toMatchObject({ holderKind: "unit", holderId: "U4", status: "available", engagement: null });
    expect(state.demoVersion).toBe(1);
  });
});

describe("roster — fiche lue hors de portée", () => {
  it("tait l'incident d'un engagement et de l'historique que le lecteur ne voit pas", () => {
    const card = {
      engagement: { engagementId: "AF-1", incidentId: "INC-1", incidentLabel: "Séisme Al Haouz", mission: "Déblaiement", since: "2026-12-15T08:00:00.000Z", by: "a", byName: "A" },
      history: [
        { kind: "added" as const, at: "2026-12-15T07:00:00.000Z", by: "a", byName: "A" },
        { kind: "engaged" as const, at: "2026-12-15T08:00:00.000Z", by: "a", byName: "A", incidentId: "INC-1", incidentLabel: "Séisme Al Haouz" },
      ],
    };
    const masked = maskCard(card, () => false, "Une autre opération");
    expect(masked.engagement).toMatchObject({ engagementId: "AF-1", incidentId: "", incidentLabel: "Une autre opération", mission: "" });
    expect(masked.history[1]).toMatchObject({ incidentId: "", incidentLabel: "Une autre opération" });
    expect(maskCard(card, () => true, "x")).toBe(card);
  });
});

