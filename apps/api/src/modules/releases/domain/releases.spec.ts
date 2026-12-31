import {
  ReleaseConflictError,
  ReleaseValidationError,
  approveRelease,
  checkRelease,
  draftRelease,
  dropRelease,
  editRelease,
  emptyReleasesState,
  findRelease,
  issueRelease,
  pendingReturn,
  recallRelease,
  restoreReleasesState,
  returnRelease,
  sendRelease,
  speaksOfMilitary,
  type ReleaseActor,
} from "@/modules/releases/domain/releases";

const com: ReleaseActor = { by: "com", byName: "La cellule", byRole: "pco_communication" };
const far: ReleaseActor = { by: "far", byName: "Le chef", byRole: "far_chef" };
const wali: ReleaseActor = { by: "wali", byName: "Le Wali", byRole: "wali" };
const now = "2026-12-31T10:00:00.000Z";
const input = { incidentId: "INC-1", title: " Abris ouverts ", text: "Trois abris sont ouverts." };
const drafted = () => draftRelease(emptyReleasesState(), input, com, now).state;
const ID = "CP-0001";

describe("Circuit d'un communiqué", () => {
  it("rédigé, il est numéroté et reste un brouillon ; sans titre ou sans texte, il est refusé", () => {
    expect(findRelease(drafted(), ID)).toMatchObject({ stage: "draft", version: 1, title: "Abris ouverts", steps: [] });
    expect(() => draftRelease(emptyReleasesState(), { ...input, title: "  " }, com, now)).toThrow(ReleaseValidationError);
    expect(() => draftRelease(emptyReleasesState(), { ...input, text: "" }, com, now)).toThrow(ReleaseValidationError);
  });

  it("qui ne touche pas aux militaires, il va droit au Wali ; sinon, ou si la Cellule le demande, on le vérifie d'abord", () => {
    expect(findRelease(sendRelease(drafted(), ID, false, com, now), ID)).toMatchObject({ stage: "approval" });
    expect(findRelease(sendRelease(drafted(), ID, true, com, now), ID)).toMatchObject({ stage: "check", checkFor: "military" });
    const asked = editRelease(drafted(), ID, { ...input, askCheck: true }, now);
    expect(findRelease(sendRelease(asked, ID, false, com, now), ID)).toMatchObject({ stage: "check", checkFor: "asked", version: 2 });
  });

  it("vérifié, approuvé, diffusé : dans cet ordre, et chaque pas garde son auteur", () => {
    let s = sendRelease(drafted(), ID, true, com, now);
    expect(() => approveRelease(s, ID, 1, wali, now)).toThrow(ReleaseConflictError);
    s = approveRelease(checkRelease(s, ID, 1, far, now), ID, 1, wali, now);
    expect(() => issueRelease(s, ID, [], com, now)).toThrow(ReleaseValidationError);
    s = issueRelease(s, ID, ["online", "agency", "inconnu"], com, now);
    const r = findRelease(s, ID);
    expect(r).toMatchObject({ stage: "out", outlets: ["agency", "online"] });
    expect(r.steps.map((x) => [x.step, x.by])).toEqual([["sent", "com"], ["checked", "far"], ["approved", "wali"], ["out", "com"]]);
    expect(() => recallRelease(s, ID, com, now)).toThrow(ReleaseConflictError);
    expect(() => editRelease(s, ID, input, now)).toThrow(ReleaseConflictError);
  });

  it("on n'approuve pas un texte qui a changé depuis qu'on l'a lu", () => {
    let s = sendRelease(drafted(), ID, false, com, now);
    s = sendRelease(editRelease(recallRelease(s, ID, com, now), ID, { ...input, text: "Quatre abris." }, now), ID, false, com, now);
    expect(() => approveRelease(s, ID, 1, wali, now)).toThrow(/a changé/);
    expect(findRelease(approveRelease(s, ID, 2, wali, now), ID).stage).toBe("approved");
  });

  it("renvoyé avec un motif, il revient en brouillon et refait tout le chemin", () => {
    let s = sendRelease(drafted(), ID, true, com, now);
    expect(() => returnRelease(s, ID, "  ", far, now)).toThrow(ReleaseValidationError);
    s = returnRelease(checkRelease(s, ID, 1, far, now), ID, "Nommer les communes.", wali, now);
    expect(pendingReturn(findRelease(s, ID))).toMatchObject({ by: "wali", note: "Nommer les communes." });
    s = sendRelease(s, ID, false, com, now);
    expect(findRelease(s, ID).stage).toBe("approval");
    expect(findRelease(s, ID).checkFor).toBeUndefined();
    expect(pendingReturn(findRelease(s, ID))).toBeUndefined();
  });

  it("seul un brouillon s'abandonne ; seul un communiqué diffusé se rectifie", () => {
    const s = sendRelease(drafted(), ID, false, com, now);
    expect(() => dropRelease(s, ID, undefined, com, now)).toThrow(ReleaseConflictError);
    expect(findRelease(dropRelease(drafted(), ID, "Doublon", com, now), ID)).toMatchObject({ stage: "dropped" });
    expect(() => draftRelease(s, { ...input, corrects: ID }, com, now)).toThrow(/rectificatif/);
    const out = issueRelease(approveRelease(s, ID, 1, wali, now), ID, ["local"], com, now);
    expect(draftRelease(out, { ...input, corrects: ID }, com, now).release).toMatchObject({ id: "CP-0002", corrects: ID });
    expect(() => draftRelease(out, { ...input, incidentId: "INC-2", corrects: ID }, com, now)).toThrow(/même opération/);
  });

  it("reconnaît un texte qui parle des militaires, en français, en anglais et en arabe", () => {
    for (const t of ["Les FAR arrivent", "Les Forces armées royales", "deux bataillons", "le génie rouvre la piste", "des soldats", "la gendarmerie", "military units", "les blessés partent par hélicoptère", "وصلت القوات المسلحة الملكية", "أفراد الجيش"]) expect([t, speaksOfMilitary(t)]).toEqual([t, true]);
    for (const t of ["Le phare de Rabat", "Trois abris sont ouverts", "un ingénieur en génie civil", "far away", "الوقاية المدنية", "ingénierie"]) expect([t, speaksOfMilitary(t)]).toEqual([t, false]);
  });

  it("relit un état enregistré et laisse ce qui n'est pas un communiqué", () => {
    const s = restoreReleasesState({ items: [...drafted().items, { id: "x" }, null], seq: 0 });
    expect(s).toMatchObject({ seq: 1, items: [{ id: ID }] });
    expect(restoreReleasesState(undefined)).toEqual(emptyReleasesState());
  });
});
