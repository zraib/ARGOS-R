import { describe, expect, it } from "vitest";
import { SHELTER_NEEDS, needsRemark, orderedNeeds, shelterNeedsText, type ShelterNeed } from "@/lib/shelter-needs";

const LABELS = Object.fromEntries(SHELTER_NEEDS.map((n) => [n, n.toUpperCase()])) as Record<ShelterNeed, string>;

describe("besoins d'un abri choisis dans une liste", () => {
  it("garde l'ordre de la liste, sans doublon ni inconnu", () => {
    expect(orderedNeeds(["psy", "eau", "eau", "inconnu"])).toEqual(["eau", "psy"]);
    expect(orderedNeeds(undefined)).toEqual([]);
  });

  it("une remarque vide ou « — » ne dit rien", () => {
    expect(needsRemark("—")).toBe("");
    expect(needsRemark("  interprète ")).toBe("interprète");
    expect(needsRemark(undefined)).toBe("");
  });

  it("se lit en une phrase : les besoins cochés, puis la remarque", () => {
    expect(shelterNeedsText({ needs: "—", needItems: ["vivres", "eau"] }, LABELS)).toBe("EAU, VIVRES");
    expect(shelterNeedsText({ needs: "interprète", needItems: ["eau"] }, LABELS)).toBe("EAU, interprète");
    expect(shelterNeedsText({ needs: "Couvertures (ancien texte)" }, LABELS)).toBe("Couvertures (ancien texte)");
    expect(shelterNeedsText({ needs: "—", needItems: [] }, LABELS)).toBe("");
  });

  it("la liste est celle du serveur", () => {
    expect(SHELTER_NEEDS).toEqual(["eau", "vivres", "couvertures", "tentes", "medical", "sanitaires", "eclairage", "chauffage", "vetements", "enfance", "psy", "personnel"]);
  });
});
