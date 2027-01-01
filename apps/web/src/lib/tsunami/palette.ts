// ============================================================================
// IRIS — les couleurs d'un tsunami sur la carte
//
// La surface de la mer : une crête tire vers le rouge, un creux vers le bleu,
// et la mer au repos reste transparente. Plus l'écart est grand, plus la
// couleur est franche. Le niveau du message, lui, a ses trois couleurs.
// ============================================================================

import type { SpreadPalette } from "@/lib/sim/spread";
import type { TsunamiLevel } from "@/lib/tsunami/coast";
import { ETA_FULL_M, ETA_REST } from "@/lib/tsunami/run";

/** Un écart de surface (m) ramené à la force d'une couleur, de 0 à 1 : la même racine que les images. */
const strengthOf = (metres: number): number => Math.sqrt(Math.min(1, metres / ETA_FULL_M));
/** En dessous de trois centimètres, la mer est au repos : rien ne se peint. */
const CALM = strengthOf(0.03);
/** À partir d'un demi-mètre, la couleur est pleine. */
const PLAIN = strengthOf(0.5);

type Rgb = readonly [number, number, number];
/** Crête : de l'ambre à l'orange, au rouge, au rouge sombre. Creux : du bleu au bleu nuit. */
const CREST: readonly Rgb[] = [[251, 191, 36], [249, 115, 22], [220, 38, 38], [127, 29, 29]];
const TROUGH: readonly Rgb[] = [[96, 165, 250], [37, 99, 235], [30, 64, 175], [23, 37, 84]];

function shade(ramp: readonly Rgb[], u: number, out: Uint8ClampedArray, o: number): void {
  const x = Math.min(0.9999, Math.max(0, u)) * (ramp.length - 1);
  const k = Math.floor(x);
  const f = x - k;
  const a = ramp[k];
  const b = ramp[k + 1];
  out[o] = a[0] + (b[0] - a[0]) * f;
  out[o + 1] = a[1] + (b[1] - a[1]) * f;
  out[o + 2] = a[2] + (b[2] - a[2]) * f;
}

const gradient = (ramp: readonly Rgb[]): string => `linear-gradient(90deg, ${ramp.map((c) => `rgb(${c.join(" ")})`).join(", ")})`;
/** Les deux dégradés, pour la légende : du plus faible au plus fort. */
export const TSUNAMI_CREST_GRADIENT = gradient(CREST);
export const TSUNAMI_TROUGH_GRADIENT = gradient(TROUGH);

/** Une valeur d'image (1 à 255, 128 au repos) devient une couleur. */
export const tsunamiPalette: SpreadPalette = (value, out, o) => {
  const s = (value - ETA_REST) / (ETA_REST - 1);
  const strength = Math.abs(s);
  if (strength <= CALM) {
    out[o + 3] = 0;
    return;
  }
  shade(s > 0 ? CREST : TROUGH, (strength - CALM) / (1 - CALM), out, o);
  // L'opacité monte en douceur : une ride de quelques centimètres se devine, un mètre se voit.
  const u = Math.min(1, (strength - CALM) / (PLAIN - CALM));
  out[o + 3] = 235 * u * u * (3 - 2 * u);
};
tsunamiPalette.rest = ETA_REST;

export const TSUNAMI_LEVEL_COLOR: Readonly<Record<TsunamiLevel, string>> = { information: "#64748B", advisory: "#F59E0B", watch: "#DC2626" };
/** Le contour de la faille et son épicentre. */
export const TSUNAMI_SOURCE_COLOR = "#7C3AED";
/** Les lignes d'égale heure d'arrivée. */
export const TSUNAMI_ISOCHRONE_COLOR = "#0F172A";
