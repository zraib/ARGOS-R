import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// ============================================================================
// Tokens de design — contrastes WCAG 2.1 (niveau AA).
//
// Les couleurs du produit sont des variables CSS de `globals.css`. Ce test les
// relit et vérifie que chaque couple texte/fond prévu par le design system
// reste lisible, en thème clair comme en thème sombre : changer une valeur
// sans regarder son contraste fait échouer la suite.
//
//   texte courant ....... 4,5:1
//   repère non textuel .. 3:1 (anneau de focus, trait d'accent)
// ============================================================================

type Rgb = [number, number, number];
type Tokens = Record<string, Rgb>;

const css = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

/** Les variables `--nom: r g b;` déclarées dans le bloc d'un sélecteur. */
function block(selector: string): Tokens {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`sélecteur introuvable : ${selector}`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const out: Tokens = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g)) out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  return out;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = block(":root");
const dark = { ...light, ...block(".dark") };
const THEMES: [string, Tokens][] = [
  ["clair", light],
  ["sombre", dark],
];
const SECTIONS = ["anticipation", "capacite", "operations", "simulation", "admin"];
const sec = (theme: string, section: string): Rgb =>
  block(theme === "sombre" ? `.dark [data-section="${section}"]` : `[data-section="${section}"]`).sec;

/** Les surfaces sur lesquelles on écrit. */
const SURFACES = ["bg", "surface", "surface-2"];

describe.each(THEMES)("thème %s", (theme, tk) => {
  it("déclare tous les tokens", () => {
    for (const name of [...SURFACES, "surface-3", "line", "line-strong", "field", "fg", "fg-2", "fg-3", "accent", "accent-fill", "accent-on", "focus", "sec"]) {
      expect(tk[name], name).toBeDefined();
    }
    for (const n of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]) expect(tk[`gray-${n}`], `gray-${n}`).toBeDefined();
  });

  it("le texte (principal, secondaire, discret) se lit sur chaque surface", () => {
    for (const surface of SURFACES) {
      for (const text of ["fg", "fg-2", "fg-3"]) {
        expect(contrast(tk[text], tk[surface]), `${text} sur ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // Sur la surface la plus appuyée (survol, puce) : principal et secondaire.
    for (const text of ["fg", "fg-2"]) expect(contrast(tk[text], tk["surface-3"]), `${text} sur surface-3`).toBeGreaterThanOrEqual(4.5);
  });

  it("l'accent se lit en texte, et le texte posé sur l'accent aussi", () => {
    for (const surface of SURFACES) expect(contrast(tk.accent, tk[surface]), `accent sur ${surface}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tk["accent-on"], tk["accent-fill"])).toBeGreaterThanOrEqual(4.5);
    for (const or of ["or-text-500", "or-text-600"]) expect(contrast(tk[or], tk.surface), or).toBeGreaterThanOrEqual(4.5);
  });

  it("la couleur de chaque section se lit en texte", () => {
    for (const section of SECTIONS) {
      for (const surface of SURFACES) {
        expect(contrast(sec(theme, section), tk[surface]), `${section} sur ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("les neutres historiques : 400 et au-delà sont des textes lisibles", () => {
    for (const n of [400, 500, 600, 700, 800, 900]) {
      for (const fond of ["surface", "gray-50"]) {
        expect(contrast(tk[`gray-${n}`], tk[fond]), `gray-${n} sur ${fond}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("le contour d'un champ de saisie se détache de chaque surface", () => {
    for (const surface of SURFACES) {
      expect(contrast(tk.field, tk[surface]), `field sur ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("l'anneau de focus se détache de chaque surface", () => {
    for (const surface of [...SURFACES, "surface-3"]) {
      expect(contrast(tk.focus, tk[surface]), `focus sur ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("chaque marque de graphique se détache de la surface d'une carte", () => {
    for (const serie of ["critique", "tendu", "nominal", "info", "accent", "cat-1", "cat-2", "cat-3", "cat-4"]) {
      expect(contrast(tk[`serie-${serie}`], tk.surface), `serie-${serie} sur surface`).toBeGreaterThanOrEqual(3);
    }
  });

  it("l'orange et le rouge d'une vigilance se détachent de la carte, et la clarté baisse à chaque cran", () => {
    for (const n of [3, 4]) expect(contrast(tk[`vigi-${n}`], tk.surface), `vigi-${n} sur surface`).toBeGreaterThanOrEqual(3);
    expect(luminance(tk["vigi-2"])).toBeGreaterThan(luminance(tk["vigi-3"]));
    expect(luminance(tk["vigi-3"])).toBeGreaterThan(luminance(tk["vigi-4"]));
  });
});
