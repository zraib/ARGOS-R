import { describe, expect, it } from "vitest";
import { plumeHref, substanceHref } from "@/lib/nav";
import { ALPHABET, indexLetter, isRead, isWhole, pictogramFor } from "@/lib/nrbc/substance";

describe("bibliothèque des substances — helpers", () => {
  it("la lettre d'index ignore les accents et range le reste sous #", () => {
    expect(indexLetter("Éthylène")).toBe("E");
    expect(indexLetter("  chlore")).toBe("C");
    expect(indexLetter("1,1-dichloroéthane")).toBe("#");
    expect(indexLetter("")).toBe("#");
  });
  it("l'alphabet compte 26 lettres puis #", () => {
    expect(ALPHABET).toHaveLength(27);
    expect(ALPHABET[26]).toBe("#");
  });
  it("le pictogramme suit la classe ADR", () => {
    expect(pictogramFor({ hazardClass: "7" })).toBe("radioactive");
    expect(pictogramFor({ hazardClass: "6.2" })).toBe("biohazard");
    expect(pictogramFor({ hazardClass: "2.3" })).toBe("toxic");
    expect(pictogramFor({})).toBe("toxic");
  });
  it("une entrée de la bibliothèque est lue, la référence que porte un panache ne l'est pas", () => {
    const ref = { id: "chlorine", un: "1017", ergGuide: "124", labels: { fr: "Chlore", en: "Chlorine", ar: "الكلور" }, ergVerified: true };
    expect(isRead(ref)).toBe(false);
    expect(isRead({ ...ref, state: "gas", hasSheet: true })).toBe(true);
  });
  it("la fiche d'un incident est complète : elle n'est pas relue au référentiel (ADR 0098)", () => {
    const ref = { id: "chlorine", un: "1017", ergGuide: "124", labels: { fr: "Chlore", en: "Chlorine", ar: "الكلور" }, ergVerified: true };
    expect(isWhole(ref)).toBe(false);
    expect(isWhole({ ...ref, state: "gas", hasSheet: true })).toBe(false);
    expect(isWhole({ ...ref, state: "gas", sheetVerified: false })).toBe(true);
  });
});

describe("une substance et son panache (ADR 0109)", () => {
  it("la fiche d'une substance a son adresse, et le simulateur s'ouvre sur elle", () => {
    expect(substanceHref("chlorine")).toBe("/simulation/substances?fiche=chlorine");
    expect(plumeHref("chlorine")).toBe("/simulation/nrbc?substance=chlorine");
  });
  it("un identifiant venu d'un jeu importé passe tel quel dans l'adresse", () => {
    expect(substanceHref("un 1005/a")).toBe("/simulation/substances?fiche=un%201005%2Fa");
    expect(new URL(plumeHref("un 1005/a"), "http://x").searchParams.get("substance")).toBe("un 1005/a");
  });
});
