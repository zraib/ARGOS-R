import { describe, expect, it } from "vitest";
import { initials } from "@/lib/data/users";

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
