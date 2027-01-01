// ============================================================================
// IRIS — la source d'un tsunami : une faille qui rompt sous la mer
//
// Deux façons de la poser. Une faille connue du golfe de Cadix, avec les
// paramètres publiés par Omira et al. (2009, NHESS 9, 1327, table 1) : ce sont
// les cinq candidates au séisme de Lisbonne de 1755, celles qui menacent la
// côte atlantique. Ou un séisme libre : un point en mer, une magnitude, un
// mécanisme ; la longueur, la largeur et le glissement en découlent par les
// relations de Wells et Coppersmith (1994, BSSA 84, table 2A, tous
// mécanismes) et par la définition du moment sismique.
//
// Le modèle ne connaît que les séismes. Un glissement de terrain sous-marin
// ou un flanc de volcan qui s'effondre ne se jouent pas ici.
// ============================================================================

import { faultDisplacement, type FaultPlane } from "@/lib/tsunami/okada";

/** Rigidité de la croûte (Pa) : celle que retient l'article des failles du golfe de Cadix. */
export const RIGIDITY = 3.0e10;

export interface TsunamiSource {
  /** Le centre du plan de faille, [lng, lat]. */
  ll: [number, number];
  /** Azimut (le plan pend à droite), pendage, angle de glissement : degrés. */
  strikeDeg: number;
  dipDeg: number;
  rakeDeg: number;
  lengthKm: number;
  widthKm: number;
  slipM: number;
  /** Du fond de la mer au haut de la faille (km). */
  topKm: number;
}

export const KNOWN_FAULTS = ["hsf", "mpf", "gbf", "pbf", "cwf"] as const;
export type KnownFault = (typeof KNOWN_FAULTS)[number];

/** Les cinq failles candidates du golfe de Cadix (Omira et al. 2009, table 1). */
export const FAULTS: Readonly<Record<KnownFault, TsunamiSource>> = {
  // Faille du Fer à cheval.
  hsf: { ll: [-9.913, 35.796], strikeDeg: 42.1, dipDeg: 35, rakeDeg: 90, lengthKm: 165, widthKm: 70, slipM: 10.7, topKm: 4 },
  // Faille Marquês de Pombal.
  mpf: { ll: [-9.89, 36.574], strikeDeg: 20, dipDeg: 35, rakeDeg: 90, lengthKm: 129, widthKm: 70, slipM: 8, topKm: 4 },
  // Faille du banc de Gorringe.
  gbf: { ll: [-11.332, 36.665], strikeDeg: 233, dipDeg: 35, rakeDeg: 90, lengthKm: 127, widthKm: 60, slipM: 8.3, topKm: 5 },
  // Faille du banc de Portimão.
  pbf: { ll: [-8.585, 36.314], strikeDeg: 266.3, dipDeg: 24, rakeDeg: 90, lengthKm: 105, widthKm: 55, slipM: 7.2, topKm: 2.5 },
  // Prisme de Cadix.
  cwf: { ll: [-8.059, 35.407], strikeDeg: 349, dipDeg: 5, rakeDeg: 90, lengthKm: 168, widthKm: 200, slipM: 10, topKm: 5 },
};

/** Moment sismique (N·m) : rigidité × surface rompue × glissement. */
export function seismicMoment(s: Pick<TsunamiSource, "lengthKm" | "widthKm" | "slipM">): number {
  return RIGIDITY * s.lengthKm * 1e3 * s.widthKm * 1e3 * s.slipM;
}

/** Magnitude de moment (Hanks et Kanamori 1979). */
export function momentMagnitude(s: Pick<TsunamiSource, "lengthKm" | "widthKm" | "slipM">): number {
  return (Math.log10(seismicMoment(s)) - 9.1) / 1.5;
}

/** Les trois mécanismes qu'on propose : l'angle de glissement de chacun. */
export const MECHANISMS = ["reverse", "normal", "strike"] as const;
export type Mechanism = (typeof MECHANISMS)[number];
export const RAKE_OF: Readonly<Record<Mechanism, number>> = { reverse: 90, normal: -90, strike: 0 };
/** Pendage usuel de chaque mécanisme, proposé d'entrée. */
export const DIP_OF: Readonly<Record<Mechanism, number>> = { reverse: 35, normal: 55, strike: 85 };

export const mechanismOf = (rakeDeg: number): Mechanism => (Math.abs(rakeDeg) < 45 || Math.abs(rakeDeg) > 135 ? "strike" : rakeDeg > 0 ? "reverse" : "normal");

/** Les dimensions qu'une magnitude suppose (Wells et Coppersmith 1994) : longueur et largeur en km, glissement en m. */
export function ruptureOf(mw: number): Pick<TsunamiSource, "lengthKm" | "widthKm" | "slipM"> {
  const lengthKm = Math.pow(10, -2.44 + 0.59 * mw);
  const widthKm = Math.pow(10, -1.01 + 0.32 * mw);
  const moment = Math.pow(10, 1.5 * mw + 9.1);
  return { lengthKm, widthKm, slipM: moment / (RIGIDITY * lengthKm * 1e3 * widthKm * 1e3) };
}

/** Un séisme libre : le point, la magnitude et le mécanisme suffisent. */
export function sourceFromMagnitude(ll: [number, number], mw: number, at: Pick<TsunamiSource, "strikeDeg" | "dipDeg" | "rakeDeg" | "topKm">): TsunamiSource {
  return { ll, ...at, ...ruptureOf(mw) };
}

/** Le plan de faille tel qu'Okada le demande : en mètres, profondeur au centre. */
export function planeOf(s: TsunamiSource): FaultPlane {
  const width = s.widthKm * 1e3;
  return {
    strikeDeg: s.strikeDeg,
    dipDeg: s.dipDeg,
    rakeDeg: s.rakeDeg,
    length: s.lengthKm * 1e3,
    width,
    slip: s.slipM,
    depth: s.topKm * 1e3 + (Math.sin((s.dipDeg * Math.PI) / 180) * width) / 2,
  };
}

const EARTH = 6_371_000;

/** Le déplacement [est, nord, haut] du fond (m) en un point, pour cette source. */
export function seafloorAt(s: TsunamiSource, plane: FaultPlane, lng: number, lat: number): [number, number, number] {
  const rad = Math.PI / 180;
  const east = (lng - s.ll[0]) * rad * EARTH * Math.cos(s.ll[1] * rad);
  const north = (lat - s.ll[1]) * rad * EARTH;
  return faultDisplacement(plane, east, north);
}

/** Les quatre coins du plan projeté en surface, dans l'ordre du tracé (haut du plan d'abord). */
export function faultOutline(s: TsunamiSource): [number, number][] {
  const rad = Math.PI / 180;
  const strike = s.strikeDeg * rad;
  const half = (s.lengthKm * 1e3) / 2;
  const across = (Math.cos(s.dipDeg * rad) * s.widthKm * 1e3) / 2;
  // Le long de l'azimut, puis vers le haut du plan (à gauche de l'azimut).
  const along: [number, number] = [Math.sin(strike), Math.cos(strike)];
  const up: [number, number] = [-Math.cos(strike), Math.sin(strike)];
  const corner = (a: number, u: number): [number, number] => {
    const east = along[0] * a * half + up[0] * u * across;
    const north = along[1] * a * half + up[1] * u * across;
    return [s.ll[0] + east / (EARTH * Math.cos(s.ll[1] * rad)) / rad, s.ll[1] + north / EARTH / rad];
  };
  return [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)];
}

/** Ce que l'écran règle : une faille connue, ou un séisme libre. */
export interface TsunamiSetup {
  fault: KnownFault | "custom";
  /** Séisme libre : magnitude, mécanisme, azimut, pendage, profondeur du haut de la faille (km). */
  magnitude: number;
  mechanism: Mechanism;
  strikeDeg: number;
  dipDeg: number;
  topKm: number;
  /** Durée jouée (h). */
  horizonH: number;
}

export const TSUNAMI_DEFAULTS: TsunamiSetup = { fault: "hsf", magnitude: 7.5, mechanism: "reverse", strikeDeg: 60, dipDeg: DIP_OF.reverse, topKm: 5, horizonH: 4 };
/** Bornes d'un séisme libre. Sous 6, le fond bouge à peine ; la relation d'échelle a été établie jusqu'à la magnitude 8 environ, et n'est qu'une extrapolation au-delà. */
export const MAGNITUDE_RANGE = [6, 9] as const;

/** La source que ces réglages décrivent ; `null` tant qu'un séisme libre n'a pas son épicentre. */
export function sourceOf(setup: TsunamiSetup, epicentre: [number, number] | null): TsunamiSource | null {
  if (setup.fault !== "custom") return FAULTS[setup.fault];
  if (!epicentre) return null;
  return sourceFromMagnitude(epicentre, setup.magnitude, { strikeDeg: setup.strikeDeg, dipDeg: setup.dipDeg, rakeDeg: RAKE_OF[setup.mechanism], topKm: setup.topKm });
}
