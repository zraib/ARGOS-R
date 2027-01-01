// ============================================================================
// IRIS — les séismes marocains qu'on sait rejouer (ADR 0106)
//
// Deux séismes dont le foyer, la magnitude et le bilan sont publiés. Rejoués
// par la même équation et comptés sur les mêmes communes, ils donnent un
// repère : « mon scénario expose trois fois ce qu'Al Haouz a exposé ». Le
// bilan est celui des autorités, tel que les sources ouvertes le rapportent ;
// la population est celle de 2024, pas celle du jour du séisme.
//
// Agadir (1960) n'y est pas : la profondeur de son foyer n'est pas établie, et
// l'équation ne rend pas un foyer à l'aplomb d'une ville.
// Pur.
// ============================================================================

import { exposedFrom, exposureOf, type Settlement } from "@/lib/quake/exposure";
import { AL_HAOUZ_2023 } from "@/lib/quake/intensity";
import { computeQuake, type QuakeRun, type QuakeSetup } from "@/lib/quake/result";

export type KnownQuakeKey = "haouz2023" | "hoceima2004";

export interface KnownQuake {
  key: KnownQuakeKey;
  epicentre: [number, number];
  setup: QuakeSetup;
  /** Le bilan publié. */
  dead: number;
  injured: number;
  /** Personnes déplacées, quand le chiffre est publié. */
  displaced: number | null;
  /** Le plus fort degré observé sur le terrain. */
  observedDegree: number;
}

export const KNOWN_QUAKES: readonly KnownQuake[] = [
  // 8 septembre 2023, 23 h 11 : Mw 6,8 à 19 km (USGS). 2 960 morts, 5 674 blessés.
  { key: "haouz2023", epicentre: [...AL_HAOUZ_2023.epicentre], setup: { magnitude: AL_HAOUZ_2023.magnitude, depthKm: AL_HAOUZ_2023.depthKm, night: true }, dead: 2960, injured: 5674, displaced: null, observedDegree: 9 },
  // 24 février 2004, 2 h 27 : Mw 6,3 à 12 km (USGS). 631 morts, 926 blessés, 15 230 déplacés.
  { key: "hoceima2004", epicentre: [-3.997, 35.142], setup: { magnitude: 6.3, depthKm: 12, night: true }, dead: 631, injured: 926, displaced: 15230, observedDegree: 9 },
];

/** Ce calcul rejoue-t-il un séisme connu ? Le jour et la nuit n'y changent rien. */
export function knownOf(run: QuakeRun): KnownQuake | null {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  return KNOWN_QUAKES.find((k) => near(k.epicentre[0], run.epicentre[0]) && near(k.epicentre[1], run.epicentre[1]) && k.setup.magnitude === run.setup.magnitude && k.setup.depthKm === run.setup.depthKm) ?? null;
}

/** Le degré où l'on compare : VII, où les constructions fragiles cèdent. */
export const ANCHOR_DEGREE = 7;

/** Un séisme connu, compté comme le calcul en cours : ses habitants au degré VII et plus, et son bilan. */
export interface Anchor {
  quake: KnownQuake;
  people: number;
  strong: number;
}

/** Les repères : chaque séisme connu, rejoué sur ces communes. */
export function anchorsOf(settlements: readonly Settlement[]): Anchor[] {
  return KNOWN_QUAKES.map((quake) => {
    const row = exposedFrom(exposureOf(computeQuake(quake.epicentre, quake.setup), settlements), ANCHOR_DEGREE);
    return { quake, people: row.people, strong: row.strong };
  });
}
