import { describe, expect, it } from "vitest";
import { doitReprendre, sortieInvolontaire, toucheVautGeste } from "@/lib/kiosque";

// ============================================================================
// Plein écran : ce qui le prend, ce qui le laisse
//
// Les navigateurs n'accordent l'écran qu'à un geste. Ces règles disent quel
// geste compte, et distinguent la sortie voulue (respectée) de la sortie subie
// (réparée au geste suivant).
// ============================================================================

const poste = { possible: true, actif: false, auto: true, quitte: false, largeur: 1440 };

describe("prendre l'écran au premier geste", () => {
  it("le prend sur un poste ordinaire", () => {
    expect(doitReprendre(poste)).toBe(true);
  });

  it("ne le reprend pas à qui l'a quitté volontairement", () => {
    expect(doitReprendre({ ...poste, quitte: true })).toBe(false);
  });

  it("ne demande rien quand la page y est déjà, quand le poste l'a refusé ou quand le navigateur ne sait pas faire", () => {
    expect(doitReprendre({ ...poste, actif: true })).toBe(false);
    expect(doitReprendre({ ...poste, auto: false })).toBe(false);
    expect(doitReprendre({ ...poste, possible: false })).toBe(false);
  });

  it("laisse les téléphones tranquilles", () => {
    expect(doitReprendre({ ...poste, largeur: 390 })).toBe(false);
  });
});

describe("sortie voulue ou subie", () => {
  it("Échap pendant qu'une fenêtre est ouverte lui était destiné", () => {
    expect(sortieInvolontaire({ dialogueOuvert: true, depuisFenetreExterne: null })).toBe(true);
  });

  it("un sélecteur de fichier qui vient de s'ouvrir explique la sortie, pas un vieux", () => {
    expect(sortieInvolontaire({ dialogueOuvert: false, depuisFenetreExterne: 3_000 })).toBe(true);
    expect(sortieInvolontaire({ dialogueOuvert: false, depuisFenetreExterne: 600_000 })).toBe(false);
  });

  it("Échap hors de toute fenêtre est une sortie voulue", () => {
    expect(sortieInvolontaire({ dialogueOuvert: false, depuisFenetreExterne: null })).toBe(false);
  });
});

describe("touches qui valent geste", () => {
  it("une lettre ou Entrée comptent ; Échap, les modificateurs et les touches de fonction non", () => {
    expect(["a", "Enter", " "].every(toucheVautGeste)).toBe(true);
    expect(["Escape", "Shift", "Control", "Meta", "Tab", "F5", "F11"].some(toucheVautGeste)).toBe(false);
  });
});
