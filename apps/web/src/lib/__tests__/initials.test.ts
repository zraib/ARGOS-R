import { describe, expect, it } from "vitest";
import { initials, nomAvecGrade } from "@/lib/data/users";

describe("initiales d'avatar", () => {
  it("prénom et nom : les deux premières lettres", () => {
    expect(initials("Mohammed Zraib")).toBe("MZ");
    expect(initials("Amina El Fassi")).toBe("AE");
  });
  it("un grade abrégé en tête ne compte pas, même composé", () => {
    expect(initials("Cdt. H. Alami")).toBe("HA");
    expect(initials("Lt-Col. S. Amrani")).toBe("SA");
  });
  it("un seul mot, ou rien d'exploitable : jamais de chaîne vide", () => {
    expect(initials("Zraib")).toBe("Z");
    expect(initials("Cdt.")).toBe("C");
    expect(initials("42")).toBe("42");
  });
});

describe("nom précédé du grade", () => {
  it("le grade s'ajoute à un nom qui ne le porte pas", () => {
    expect(nomAvecGrade({ nom: "H. Alami", grade: "Commandant" })).toBe("Commandant H. Alami");
    expect(nomAvecGrade({ nom: "Zraib" })).toBe("Zraib");
  });
  it("jamais deux grades", () => {
    expect(nomAvecGrade({ nom: "Cdt. H. Alami", grade: "Commandant" })).toBe("Cdt. H. Alami");
  });
});
