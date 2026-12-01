import { setDisplayName, displayName } from "@/modules/iam/users.service";

// ============================================================================
// Le profil montre « Prénom Nom » et le renvoie tel quel quand on l'enregistre.
// L'écrire dans `nom` doublait le prénom à chaque enregistrement.
// ============================================================================

describe("Profil — nom affiché", () => {
  it("le nom complet renvoyé tel quel ne double pas le prénom", () => {
    const u = { nom: "Bennani", prenom: "Karim" };
    setDisplayName(u, displayName(u));
    expect(displayName(u)).toBe("Karim Bennani");
    expect(u).toEqual({ nom: "Bennani", prenom: "Karim" });
  });

  it("changer le nom de famille garde le prénom", () => {
    const u = { nom: "Bennani", prenom: "Karim" };
    setDisplayName(u, "Karim  El Bennani ");
    expect(u).toEqual({ nom: "El Bennani", prenom: "Karim" });
  });

  it("changer aussi le prénom : le nom saisi devient le nom affiché complet", () => {
    const u: { nom: string; prenom?: string } = { nom: "Bennani", prenom: "Karim" };
    setDisplayName(u, "Nabil Bennani");
    expect(displayName(u)).toBe("Nabil Bennani");
  });

  it("un compte sans prénom garde le nom saisi", () => {
    const u: { nom: string; prenom?: string } = { nom: "Cdt. H. Alami" };
    setDisplayName(u, "Cdt. Hamid Alami");
    expect(displayName(u)).toBe("Cdt. Hamid Alami");
  });
});
