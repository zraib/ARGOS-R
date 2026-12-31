import { ARMES, rankTitle } from "@/shared/armes";

describe("le grade et l'arme devant le nom (réponse 12)", () => {
  it("se disent comme on les dit", () => {
    expect(rankTitle({ grade: "Colonel", arme: "infanterie" })).toBe("Colonel d'infanterie");
    expect(rankTitle({ grade: "Commandant", arme: "genie" })).toBe("Commandant du génie");
    expect(rankTitle({ grade: "Capitaine", arme: "sante" })).toBe("Capitaine de la santé");
  });
  it("un médecin dit déjà son service, une arme sans grade ne se dit pas", () => {
    expect(rankTitle({ grade: "Médecin-Colonel", arme: "sante" })).toBe("Médecin-Colonel");
    expect(rankTitle({ arme: "genie" })).toBeUndefined();
    expect(rankTitle({ grade: "  " })).toBeUndefined();
    expect(rankTitle({ grade: "Colonel", arme: "inconnue" })).toBe("Colonel");
  });
  it("chaque arme de la liste a sa formule", () => {
    for (const arme of ARMES) expect(rankTitle({ grade: "Colonel", arme })).toMatch(/^Colonel (d'|du |des |de l'|de la )/);
  });
});
