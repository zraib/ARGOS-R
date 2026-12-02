import { describe, expect, it } from "vitest";
import { sitrepEntityName, sitrepPublished, sitrepRef } from "@/lib/sitreps";

const entities = {
  hospitals: [{ id: "H1", nom: "Hôpital Militaire Avicenne" }],
  units: [{ id: "U2", nom: "3e Bataillon du Génie" }],
  shelters: [],
  morgues: [],
};

describe("comptes rendus de situation", () => {
  it("nomme l'entité qui a rendu compte, ou garde son identifiant si le poste ne la connaît pas", () => {
    expect(sitrepEntityName({ entityKind: "hospital", entityId: "H1" }, entities)).toBe("Hôpital Militaire Avicenne");
    expect(sitrepEntityName({ entityKind: "unit", entityId: "U2" }, entities)).toBe("3e Bataillon du Génie");
    expect(sitrepEntityName({ entityKind: "shelter", entityId: "A9" }, entities)).toBe("A9");
  });

  it("référence numérotée et date lisible, sans inventer une date absente", () => {
    expect(sitrepRef({ number: 7 })).toBe("SITREP-007");
    expect(sitrepRef({ number: 1234 })).toBe("SITREP-1234");
    expect(sitrepPublished({ publishedAt: "pas une date" })).toBe("pas une date");
    expect(sitrepPublished({ publishedAt: "" })).toBe("—");
    expect(sitrepPublished({ publishedAt: "2026-11-30T08:15:00.000Z" })).toMatch(/30 nov\. 2026/);
  });
});
