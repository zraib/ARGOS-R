import { generateTempCode, hashPassword, isPasswordHash, safeEqual, verifyPassword } from "@/modules/iam/password-hash";

// ============================================================================
// Empreintes de mot de passe : ce que le registre garde n'est plus le mot de
// passe, et ce qui était gardé en clair avant ce lot vérifie encore.
// ============================================================================

describe("password-hash — empreintes scrypt", () => {
  it("l'empreinte ne contient pas le mot de passe et vérifie le bon secret seulement", () => {
    const stored = hashPassword("Rabat-2026!");
    expect(stored).toMatch(/^scrypt\$16384\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(stored).not.toContain("Rabat-2026!");
    expect(isPasswordHash(stored)).toBe(true);
    expect(verifyPassword("Rabat-2026!", stored)).toBe(true);
    expect(verifyPassword("rabat-2026!", stored)).toBe(false);
    expect(verifyPassword("", stored)).toBe(false);
  });

  it("sel aléatoire : deux empreintes du même mot de passe diffèrent", () => {
    expect(hashPassword("argos")).not.toBe(hashPassword("argos"));
  });

  it("un mot de passe hérité en clair vérifie encore (pour être migré), rien d'autre", () => {
    expect(isPasswordHash("argos")).toBe(false);
    expect(verifyPassword("argos", "argos")).toBe(true);
    expect(verifyPassword("argos2", "argos")).toBe(false);
  });

  it("une valeur absente ou une empreinte illisible ne vérifie jamais", () => {
    expect(verifyPassword("argos", undefined)).toBe(false);
    expect(verifyPassword("argos", null)).toBe(false);
    expect(verifyPassword("argos", "")).toBe(false);
    expect(verifyPassword("argos", "scrypt$abc$$")).toBe(false);
    expect(verifyPassword("argos", "scrypt$16384$c2Vs$")).toBe(false);
  });

  it("safeEqual compare en temps constant et refuse les longueurs différentes", () => {
    expect(safeEqual("A7X2-K9D3", "A7X2-K9D3")).toBe(true);
    expect(safeEqual("A7X2-K9D3", "A7X2-K9D4")).toBe(false);
    expect(safeEqual("A7X2", "A7X2-K9D3")).toBe(false);
  });

  it("les codes provisoires suivent le format XXXX-XXXX sans caractères ambigus", () => {
    const codes = new Set(Array.from({ length: 200 }, generateTempCode));
    for (const c of codes) expect(c).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(codes.size).toBeGreaterThan(195);
  });
});
