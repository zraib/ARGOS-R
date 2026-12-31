import { describe, expect, it } from "vitest";
import { initials, nomAvecGrade, nomSeul } from "@/lib/data/users";

describe("initiales d'avatar", () => {
  it("prénom et nom : les deux premières lettres", () => {
    expect(initials("Mohammed Zraib")).toBe("MZ");
    expect(initials("Amina El Fassi")).toBe("AE");
  });
  it("un grade abrégé en tête ne compte pas, même composé", () => {
    expect(initials("Cdt. H. Alami")).toBe("HA");
    expect(initials("Lt-Col. S. Amrani")).toBe("SA");
  });
  it("un grade ou un titre en toutes lettres non plus", () => {
    const attendu = {
      "Colonel-major Adil Berrami": "AB", "Colonel Tarik Mansouri": "TM", "Lt-Colonel Mehdi Kettani": "MK", "Lieutenant-Colonel Mehdi Kettani": "MK",
      "Médecin-Cdt Nadia Zerouali": "NZ", "Général de Division Omar Alami": "OA", "Commissaire divisionnaire Nabil Chraibi": "NC",
      "Administratrice générale Amina Naciri": "AN", "Ingénieure en chef Leila Berrada": "LB", "Attachée de presse Imane Ouazzani": "IO", "Adjudant-chef Elias Saidi": "ES",
    };
    expect(Object.fromEntries(Object.keys(attendu).map((nom) => [nom, initials(nom)]))).toEqual(attendu);
    expect(initials("Commandant de l'intendance Fouad Alaoui")).toBe("FA");
    expect(initials("Lt-Colonel du génie Mehdi Kettani")).toBe("MK");
    expect(initials("Colonel-major d'infanterie Adil Berrami")).toBe("AB");
    expect(nomSeul("Commandant de l'intendance Fouad Alaoui")).toBe("Fouad Alaoui");
    expect(nomSeul("Farid Chafik")).toBe("Farid Chafik");
    // Un nom de famille qui ressemble à un grade reste un nom.
    expect(initials("Colonel")).toBe("C");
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
