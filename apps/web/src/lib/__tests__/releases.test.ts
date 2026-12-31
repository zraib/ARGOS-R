import { describe, expect, it } from "vitest";
import { awaitingMe, circuitOf, releaseText, returnedFor, since, type ReleaseStep, type ReleaseView } from "@/lib/releases";

const step = (name: ReleaseStep["step"], minute: number, note?: string): ReleaseStep => ({ step: name, by: "x", byName: "X", byRole: "wali", at: `2026-12-31T10:${String(minute).padStart(2, "0")}:00.000Z`, ...(note ? { note } : {}) });
const release = (over: Partial<ReleaseView>): ReleaseView =>
  ({ id: "CP-0001", number: 1, incidentId: "INC-1", title: "Titre", text: "Texte", stage: "draft", version: 1, askCheck: false, by: "c", byName: "C", byRole: "pco_communication", at: "2026-12-31T09:00:00.000Z", editedAt: "2026-12-31T09:00:00.000Z", steps: [], may: [], awaitsMe: false, desk: "far", ...over }) as ReleaseView;
const states = (r: ReleaseView) => circuitOf(r).map((s) => s.state);

describe("circuit d'un communiqué", () => {
  it("un brouillon est en écriture, tout le reste est à venir", () => {
    expect(states(release({}))).toEqual(["now", "todo", "todo", "todo"]);
  });
  it("sans rien de militaire, la vérification est sautée ; sinon elle se lit à sa place", () => {
    expect(states(release({ stage: "approval", steps: [step("sent", 1)] }))).toEqual(["done", "skip", "now", "todo"]);
    expect(states(release({ stage: "check", checkFor: "military", steps: [step("sent", 1)] }))).toEqual(["done", "now", "todo", "todo"]);
  });
  it("diffusé, chaque étape porte celui qui l'a passée", () => {
    const steps = [step("sent", 1), step("checked", 2), step("approved", 3), step("out", 4)];
    const c = circuitOf(release({ stage: "out", checkFor: "asked", steps }));
    expect(c.map((s) => s.state)).toEqual(["done", "done", "done", "done"]);
    expect(c.map((s) => s.by?.at)).toEqual(steps.map((s) => s.at));
  });
  it("renvoyé puis renvoyé au Wali, seul le dernier passage compte", () => {
    const back = release({ steps: [step("sent", 1), step("checked", 2), step("returned", 3, "Trop long")], checkFor: "military" });
    expect(returnedFor(back)?.note).toBe("Trop long");
    expect(states(back)).toEqual(["now", "todo", "todo", "todo"]);
    const again = release({ ...back, stage: "check", steps: [...back.steps, step("sent", 5)] });
    expect(states(again)).toEqual(["done", "now", "todo", "todo"]);
    expect(returnedFor(again)).toBeUndefined();
  });
  it("ce qui attend ce compte vient du plus ancien au plus récent", () => {
    const board = { writesFor: [], releases: [release({ id: "B", awaitsMe: true, steps: [step("sent", 9)] }), release({ id: "C" }), release({ id: "A", awaitsMe: true, steps: [step("sent", 2)] })] };
    expect(awaitingMe(board).map((r) => r.id)).toEqual(["A", "B"]);
    expect(awaitingMe(null)).toEqual([]);
    expect(since(release({}))).toBe("2026-12-31T09:00:00.000Z");
  });
  it("le texte s'emporte avec son titre", () => {
    expect(releaseText(release({}))).toBe("Titre\n\nTexte\n");
  });
});
