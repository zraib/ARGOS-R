import { describe, expect, it } from "vitest";
import { nameAfterPick, type ExerciseView } from "@/lib/exercises";
import { exercisePlayHref, scenarioHref } from "@/lib/nav";
import { linkChoices, linkTarget, mayPlay, type LinkRegisters } from "@/lib/scenario-links";
import type { ScenarioLink } from "@/lib/scenarios";

// ============================================================================
// Ce qu'un scénario a fait écrire ou jouer (ADR 0100, ADR 0108) : ce qui se
// relie se choisit dans les registres, un lien mène à sa fiche tant qu'elle
// existe, et un exercice s'ouvre sur un scénario.
// ============================================================================

const exercise = (id: string, name: string, status: "open" | "closed" = "closed"): ExerciseView => ({
  id,
  name,
  goal: "",
  start: "means",
  scenario: null,
  status,
  openedAt: "2027-01-01T08:00:00.000Z",
  openedByName: "Col. Berrami",
  closedAt: status === "closed" ? "2027-01-01T10:00:00.000Z" : null,
  closedByName: status === "closed" ? "Col. Berrami" : null,
  lesson: "",
  participants: [],
});

const REGISTERS: LinkRegisters = {
  plans: [
    { id: "PL-1", name: "Plan ORSEC séisme Haut Atlas", status: "active" },
    { id: "PL-2", name: "Plan crue du Gharb", status: "draft" },
    { id: "PL-3", name: "Ancien plan", status: "expired" },
  ],
  exercises: [exercise("EX-2", "Nuit blanche", "open"), exercise("EX-1", "Crue de printemps")],
};
const link = (kind: ScenarioLink["kind"], id: string, label = ""): ScenarioLink => ({ kind, id, label });

describe("relier un plan ou un exercice", () => {
  it("propose ce que le registre tient et qui n'est pas déjà relié ; un plan échu ne se relie plus", () => {
    expect(linkChoices("plan", REGISTERS, [])).toEqual([
      { id: "PL-1", label: "Plan ORSEC séisme Haut Atlas" },
      { id: "PL-2", label: "Plan crue du Gharb" },
    ]);
    expect(linkChoices("plan", REGISTERS, [link("plan", "PL-1"), link("exercise", "PL-2")]).map((c) => c.id)).toEqual(["PL-2"]);
    expect(linkChoices("exercise", REGISTERS, [link("exercise", "EX-2")]).map((c) => c.id)).toEqual(["EX-1"]);
  });

  it("ne propose rien à qui ne lit pas le registre, et borne l'intitulé comme le serveur", () => {
    expect(linkChoices("plan", { plans: null, exercises: null }, [])).toEqual([]);
    expect(linkChoices("exercise", { plans: null, exercises: null }, [])).toEqual([]);
    const long = { plans: [{ id: "PL-9", name: "x".repeat(200), status: "active" as const }], exercises: null };
    expect(linkChoices("plan", long, [])[0].label).toHaveLength(80);
  });

  it("un lien mène à la fiche que le registre tient encore, et à rien sinon", () => {
    expect(linkTarget(link("plan", "PL-1"), REGISTERS)).toEqual({ href: "/anticipation/plans?plan=PL-1", exercise: null });
    // Un plan échu reste au registre : le lien posé avant y mène toujours.
    expect(linkTarget(link("plan", "PL-3"), REGISTERS)?.href).toBe("/anticipation/plans?plan=PL-3");
    expect(linkTarget(link("plan", "PL-014"), REGISTERS)).toBeNull();
    expect(linkTarget(link("exercise", "EX-2"), REGISTERS)).toMatchObject({ href: "/simulation/exercice?ex=EX-2", exercise: { status: "open" } });
    // Un exercice effacé : la trace reste sur la fiche, sans lien.
    expect(linkTarget(link("exercise", "EX-7"), REGISTERS)).toBeNull();
    // Dans un exercice, ou pour qui ne lit pas les registres : du texte.
    expect(linkTarget(link("exercise", "EX-2"), { plans: null, exercises: null })).toBeNull();
    expect(linkTarget(link("plan", "PL-1"), { plans: null, exercises: null })).toBeNull();
  });
});

describe("jouer un scénario en exercice", () => {
  it("se propose à qui ouvre des exercices, tant qu'aucun ne tourne et que la fiche n'est pas archivée", () => {
    expect(mayPlay({ canRun: true, open: null }, "draft")).toBe(true);
    expect(mayPlay({ canRun: true, open: null }, "used")).toBe(true);
    expect(mayPlay({ canRun: true, open: null }, "archived")).toBe(false);
    expect(mayPlay({ canRun: false, open: null }, "computed")).toBe(false);
    expect(mayPlay({ canRun: true, open: exercise("EX-2", "Nuit blanche", "open") }, "computed")).toBe(false);
    // Dans un exercice, le registre des exercices ne se lit pas.
    expect(mayPlay(null, "computed")).toBe(false);
  });

  it("les adresses portent la référence", () => {
    expect(exercisePlayHref("SIM-3")).toBe("/simulation/exercice?scenario=SIM-3");
    expect(scenarioHref("SIM-3")).toBe("/simulation/scenarios?scenario=SIM-3");
  });

  it("le nom du scénario sert de nom à l'exercice tant qu'on n'en a pas écrit un autre", () => {
    expect(nameAfterPick("", null, "Séisme du Haouz")).toBe("Séisme du Haouz");
    // On change de scénario sans avoir touché au nom : il suit.
    expect(nameAfterPick("Séisme du Haouz", "Séisme du Haouz", "Crue du Sebou")).toBe("Crue du Sebou");
    // On a écrit le sien : il reste.
    expect(nameAfterPick("Nuit blanche", "Séisme du Haouz", "Crue du Sebou")).toBe("Nuit blanche");
    // On retire le scénario : le nom proposé s'en va, le sien reste.
    expect(nameAfterPick("Séisme du Haouz", "Séisme du Haouz", null)).toBe("");
    expect(nameAfterPick("Nuit blanche", "Séisme du Haouz", null)).toBe("Nuit blanche");
    expect(nameAfterPick("", null, "x".repeat(200))).toHaveLength(80);
  });
});
