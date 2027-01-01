import {
  closeExercise,
  currentExercise,
  emptyExercisesState,
  eraseExercise,
  ExerciseConflictError,
  ExerciseNotFoundError,
  ExerciseValidationError,
  joinExercise,
  openExercise,
  reopenExercise,
  restoreExercisesState,
} from "@/modules/exercises/domain/exercise";

const COIA = { username: "a.berrami", name: "Général Berrami", role: "coia" };
const WALI = { username: "w.marrakech", name: "Wali", role: "wali" };
const T0 = "2027-01-04T09:00:00.000Z";
const T1 = "2027-01-04T12:00:00.000Z";
const opened = () => openExercise(emptyExercisesState(), { name: "  Séisme   de nuit ", goal: "Tenir deux heures", start: "means" }, COIA, T0).state;

describe("Exercices : le registre", () => {
  it("un seul est ouvert à la fois, et il a un nom", () => {
    const s = opened();
    expect(currentExercise(s)).toMatchObject({ id: "EX-1", name: "Séisme de nuit", status: "open", openedByName: "Général Berrami", participants: [] });
    expect(() => openExercise(s, { name: "Autre", start: "sample" }, COIA, T0)).toThrow(ExerciseConflictError);
    expect(() => openExercise(emptyExercisesState(), { name: "  ", start: "means" }, COIA, T0)).toThrow(ExerciseValidationError);
    expect(() => openExercise(emptyExercisesState(), { name: "x".repeat(81), start: "means" }, COIA, T0)).toThrow(ExerciseValidationError);
  });

  it("chacun est compté une fois, à sa première entrée", () => {
    const once = joinExercise(opened(), "EX-1", WALI, T0).state;
    const twice = joinExercise(once, "EX-1", { ...WALI, role: "interieur" }, T1).state;
    expect(currentExercise(twice)?.participants).toEqual([{ ...WALI, at: T0 }]);
    expect(() => joinExercise(once, "EX-9", WALI, T0)).toThrow(ExerciseNotFoundError);
  });

  it("fermé, on n'y entre plus ; rouvert, on reprend ; effacé, il n'en reste rien", () => {
    const closed = closeExercise(opened(), "EX-1", " Le relais a manqué. ", COIA, T1);
    expect(closed.exercise).toMatchObject({ status: "closed", closedAt: T1, lesson: "Le relais a manqué." });
    expect(currentExercise(closed.state)).toBeUndefined();
    expect(() => joinExercise(closed.state, "EX-1", WALI, T1)).toThrow(ExerciseConflictError);
    expect(() => closeExercise(closed.state, "EX-1", "", COIA, T1)).toThrow(ExerciseConflictError);
    // Le bilan écrit à la première fermeture se relit pendant qu'on rejoue.
    expect(reopenExercise(closed.state, "EX-1").exercise).toMatchObject({ status: "open", closedAt: null, lesson: "Le relais a manqué." });
    expect(() => eraseExercise(opened(), "EX-1")).toThrow(ExerciseConflictError);
    expect(eraseExercise(closed.state, "EX-1").items).toEqual([]);
  });

  it("on ne rouvre pas un exercice pendant qu'un autre tourne", () => {
    const first = closeExercise(opened(), "EX-1", "", COIA, T1).state;
    const second = openExercise(first, { name: "Crue", start: "sample" }, COIA, T1);
    expect(second.exercise.id).toBe("EX-2");
    expect(() => reopenExercise(second.state, "EX-1")).toThrow(ExerciseConflictError);
  });

  it("garde le scénario qu'il joue, d'une fermeture à l'autre, et relit un registre d'avant (ADR 0108)", () => {
    const played = { id: "SIM-3", name: "  Séisme   du Haouz ", hazard: "earthquake" };
    const x = openExercise(emptyExercisesState(), { name: "Nuit blanche", start: "means", scenario: played }, COIA, T0);
    expect(x.exercise.scenario).toEqual({ id: "SIM-3", name: "Séisme du Haouz", hazard: "earthquake" });
    const closed = closeExercise(x.state, "EX-1", "", COIA, T1).state;
    expect(reopenExercise(closed, "EX-1").exercise.scenario).toMatchObject({ id: "SIM-3" });
    expect(restoreExercisesState(JSON.parse(JSON.stringify(closed))).items[0].scenario).toEqual({ id: "SIM-3", name: "Séisme du Haouz", hazard: "earthquake" });
    // Sans scénario, ou avec une référence qui ne se lit pas : aucun.
    expect(opened().items[0].scenario).toBeNull();
    const old = JSON.parse(JSON.stringify(closed)) as { items: Record<string, unknown>[] };
    delete old.items[0].scenario;
    expect(restoreExercisesState(old).items[0].scenario).toBeNull();
    old.items[0].scenario = { id: "../SIM-3", name: "x" };
    expect(restoreExercisesState(old).items[0].scenario).toBeNull();
  });

  it("relit son état, écarte ce qui est illisible et ne réemploie pas un numéro", () => {
    const s = closeExercise(opened(), "EX-1", "", COIA, T1).state;
    expect(restoreExercisesState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(restoreExercisesState({ items: [null, { id: "../x", name: "a" }, { id: "EX-7", name: "Vieux", status: "?" }], seq: 2 })).toMatchObject({
      seq: 7,
      items: [{ id: "EX-7", status: "closed", start: "means", participants: [] }],
    });
    expect(restoreExercisesState("x")).toEqual(emptyExercisesState());
  });
});
