import { closeness, nameWords } from "@/modules/families/domain/closeness";

describe("Rapprocher deux noms écrits différemment", () => {
  it.each([
    ["Aït Brahim", "Mohammed", "AIT BRAHIM Mohamed"],
    ["Aït Brahim", "Mohamed", "Md. Ait-Brahim"],
    ["El Idrissi", "Khadija", "Hadidja Idrissi"],
    ["Bourhim", "Fatima", "Mme Fatima Bourhim"],
    ["N'Aït Lahcen", "Saïd", "Said Naitlahsen"],
  ])("%s %s ≈ %s", (lastName, firstName, known) => {
    expect(["exact", "near"]).toContain(closeness({ lastName, firstName }, known));
  });

  it("dit à quel point ils se ressemblent", () => {
    expect(closeness({ lastName: "Amghar", firstName: "Hassan" }, "Hassan Amghar")).toBe("exact");
    // Une transcription voisine.
    expect(closeness({ lastName: "Oukhrib", firstName: "Rachid" }, "Rachid Oukhrid")).toBe("near");
    expect(closeness({ lastName: "Benhima", firstName: "Youssef" }, "Yusuf Benhima")).toBe("near");
    // Même famille : le prénom n'est pas celui-là, ou personne ne l'a dit.
    expect(closeness({ lastName: "Amghar", firstName: "Samira" }, "Hassan Amghar")).toBe("family");
    expect(closeness({ lastName: "Amghar" }, "Hassan Amghar")).toBe("family");
  });

  it("n'invente pas de ressemblance", () => {
    expect(closeness({ lastName: "Amghar", firstName: "Hassan" }, "Hassan Alaoui")).toBeNull();
    // Un nom court ne tolère aucune lettre de travers.
    expect(closeness({ lastName: "Ali" }, "Omar Alj")).toBeNull();
    expect(closeness({ lastName: "" }, "Omar Alj")).toBeNull();
    expect(closeness({ lastName: "Amghar" }, "")).toBeNull();
  });

  it("rattache les particules et oublie l'article et les titres", () => {
    expect(nameWords("Mme Fatima El Aït Taleb")).toEqual(nameWords("fatima aittaleb"));
  });
});
