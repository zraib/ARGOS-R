import { describe, expect, it } from "vitest";
import { insetBetween, type Rect } from "@/lib/launcher";

const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

// La carte occupe tout l'écran sous la barre du haut (56 px).
const carte = rect(0, 56, 1440, 844);

describe("insetBetween — place que la fenêtre des sections prend à la carte", () => {
  it("fenêtre ancrée à gauche : marge à gauche, bord droit de la fenêtre plus 24 px", () => {
    expect(insetBetween(carte, rect(16, 72, 540, 600))).toEqual({ top: 0, right: 0, bottom: 0, left: 580 });
  });

  it("fenêtre ancrée à droite (arabe) : marge à droite", () => {
    expect(insetBetween(carte, rect(1440 - 16 - 540, 72, 540, 600))).toEqual({ top: 0, right: 580, bottom: 0, left: 0 });
  });

  it("feuille basse sur téléphone : marge en bas", () => {
    const tel = rect(0, 56, 390, 788);
    expect(insetBetween(tel, rect(0, 400, 390, 444))).toEqual({ top: 0, right: 0, bottom: 468, left: 0 });
  });

  it("fenêtre non rendue (taille nulle) : aucune marge", () => {
    expect(insetBetween(carte, rect(0, 0, 0, 0))).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});
