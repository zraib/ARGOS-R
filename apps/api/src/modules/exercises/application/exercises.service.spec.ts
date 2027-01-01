// ============================================================================
// IRIS — ouvrir un exercice sur un scénario (ADR 0108), sans HTTP : ce que la
// matrice des rôles ne laisse pas essayer par la route.
// ============================================================================

import { ExercisesService } from "@/modules/exercises/application/exercises.service";
import { emptyExercisesState, ExerciseValidationError, type ExercisesState } from "@/modules/exercises/domain/exercise";
import { ExerciseWorldError, type ExerciseScenarios, type ExerciseWorld, type StartingState } from "@/modules/exercises/ports/exercises.ports";

const BY = { username: "a.berrami", name: "Col. Berrami", role: "coia" };

function station(options: { broken?: boolean } = {}) {
  let saved: ExercisesState = emptyExercisesState();
  const noted: string[] = [];
  const prepared: StartingState[] = [];
  const world: ExerciseWorld = {
    prepare: (_id, starting) => void prepared.push(starting),
    run: async () => {
      if (options.broken) throw new ExerciseWorldError("L'exercice n'a pas démarré à temps.");
    },
    stop: async () => undefined,
    erase: () => undefined,
    admit: () => undefined,
    pass: async () => "jeton",
  };
  const scenarios: ExerciseScenarios = {
    played: (id) => (id === "SIM-3" ? { scenario: { id, name: "Séisme du Haouz", hazard: "earthquake" }, archived: false, starting: { seq: 7, scenarios: [{ id }] } } : undefined),
    note: (scenarioId, exercise) => void noted.push(`${scenarioId} ← ${exercise.id} ${exercise.name}`),
  };
  const service = new ExercisesService(
    { load: () => saved, save: (state) => void (saved = state) },
    world,
    { registry: () => ({}), nameOf: (m) => m, everyone: () => [], isActive: () => true },
    { starting: () => ({ iam: {}, domain: { incidents: [] } }) },
    scenarios,
    { opened: () => undefined, closed: () => undefined, changed: () => undefined },
    { now: () => new Date("2027-01-01T10:00:00Z") },
  );
  return { service, noted, prepared, saved: () => saved };
}

describe("Ouvrir un exercice sur un scénario (ADR 0108)", () => {
  it("un compte qui ne lit pas le registre des scénarios n'en joue aucun, et n'apprend rien de la référence", async () => {
    const { service, noted, prepared, saved } = station();
    await expect(service.open({ name: "Nuit blanche", start: "means", scenarioId: "SIM-3" }, BY, false)).rejects.toThrow(new ExerciseValidationError("Scénario inconnu."));
    await expect(service.open({ name: "Nuit blanche", start: "means", scenarioId: "SIM-3" }, BY)).rejects.toThrow("Scénario inconnu.");
    expect(saved().items).toEqual([]);
    expect(prepared).toEqual([]);
    expect(noted).toEqual([]);
  });

  it("la fiche du scénario n'est marquée qu'une fois l'exercice ouvert", async () => {
    const failing = station({ broken: true });
    await expect(failing.service.open({ name: "Nuit blanche", start: "means", scenarioId: "SIM-3" }, BY, true)).rejects.toThrow(ExerciseWorldError);
    expect(failing.noted).toEqual([]);
    expect(failing.saved().items).toEqual([]);

    const { service, noted, prepared } = station();
    const x = await service.open({ name: "Nuit blanche", start: "means", scenarioId: " SIM-3 " }, BY, true);
    expect(x.scenario).toEqual({ id: "SIM-3", name: "Séisme du Haouz", hazard: "earthquake" });
    expect(noted).toEqual(["SIM-3 ← EX-1 Nuit blanche"]);
    expect(prepared).toEqual([{ iam: {}, domain: { incidents: [] }, scenarios: { seq: 7, scenarios: [{ id: "SIM-3" }] } }]);
  });

  it("une référence vide vaut « aucun scénario »", async () => {
    const { service, prepared } = station();
    expect((await service.open({ name: "Sans scénario", start: "means", scenarioId: "  " }, BY, true)).scenario).toBeNull();
    expect(prepared[0]).not.toHaveProperty("scenarios");
  });
});
