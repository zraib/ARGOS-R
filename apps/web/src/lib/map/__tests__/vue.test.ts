import { describe, expect, it } from "vitest";
import { MAP_CENTER } from "@/lib/map/style";
import { coordText, currentMapCenter, framePadding, publishMapCenter, readCoord, readSeed, screenIsRtl } from "@/lib/map/vue";

describe("centre de la vue de carte", () => {
  it("rend le centre d'ouverture tant qu'aucune carte n'est montée", () => {
    expect(currentMapCenter()).toEqual(MAP_CENTER);
  });

  it("lit le centre que publie la carte, puis l'oublie à son démontage", () => {
    const retirer = publishMapCenter(() => [-8.01, 31.63]);
    expect(currentMapCenter()).toEqual([-8.01, 31.63]);
    retirer();
    expect(currentMapCenter()).toEqual(MAP_CENTER);
  });

  it("le démontage d'une ancienne carte ne retire pas la lecture de la nouvelle", () => {
    const retirerAncienne = publishMapCenter(() => [0, 0]);
    const retirerNouvelle = publishMapCenter(() => [-5, 34]);
    retirerAncienne();
    expect(currentMapCenter()).toEqual([-5, 34]);
    retirerNouvelle();
  });
});

describe("coordonnées saisies au clavier", () => {
  it("lit des degrés décimaux, au point ou à la virgule", () => {
    expect(readCoord("31.63", 90)).toBe(31.63);
    expect(readCoord(" -7,99 ", 180)).toBe(-7.99);
    expect(readCoord("", 90)).toBeNull();
    expect(readCoord("   ", 180)).toBeNull();
  });

  it("refuse une saisie illisible ou hors bornes", () => {
    expect(readCoord("abc", 90)).toBeNaN();
    expect(readCoord("91", 90)).toBeNaN();
    expect(readCoord("-180.5", 180)).toBeNaN();
    expect(readCoord("90", 90)).toBe(90);
    expect(readCoord("-180", 180)).toBe(-180);
  });

  it("ne rend un point que si les deux champs sont valides, dans l'ordre longitude, latitude", () => {
    expect(readSeed("31.63", "-7.99")).toEqual([-7.99, 31.63]);
    expect(readSeed("31.63", "")).toBeNull();
    expect(readSeed("", "-7.99")).toBeNull();
    expect(readSeed("95", "-7.99")).toBeNull();
    expect(readSeed("31.63", "200")).toBeNull();
  });

  it("affiche une coordonnée à quatre décimales", () => {
    expect(coordText(31.628947)).toBe("31.6289");
    expect(coordText(-8)).toBe("-8.0000");
  });
});

describe("marges d'un cadrage", () => {
  const marges = { top: 80, bottom: 96, start: 420, end: 60 };

  it("réserve la place du panneau à gauche quand l'écran se lit de gauche à droite", () => {
    expect(framePadding(marges, false)).toEqual({ top: 80, bottom: 96, left: 420, right: 60 });
  });

  it("la réserve passe à droite quand l'écran se lit de droite à gauche", () => {
    expect(framePadding(marges, true)).toEqual({ top: 80, bottom: 96, left: 60, right: 420 });
  });

  it("sans document (rendu serveur, test), l'écran se lit de gauche à droite", () => {
    expect(screenIsRtl()).toBe(false);
  });
});
