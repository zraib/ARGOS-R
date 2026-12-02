// Cotes des quatre maquettes, communes au dessin fixe (SVG) et à la scène
// animée (WebGL).
//
// Les deux rendus décrivent LE MÊME objet, vu du MÊME point : le fondu de l'un
// à l'autre ne doit rien déplacer. Toute cote vit donc ici, une seule fois.
// Ce fichier ne contient que des nombres : il est chargé par toutes les pages
// qui montrent un emblème, et n'importe rien.
//
// Repère : x vers la droite, y vers le haut, z vers l'observateur ; l'unité est
// arbitraire (le socle fait un peu plus de 2 de large). Un angle « autour de la
// verticale » tourne dans le sens horaire vu du dessus : (r·cos a, r·sin a).

const DEG = Math.PI / 180;

/** Point de vue : une plongée de trois quarts, façon maquette posée sur table. */
export const VIEW = {
  azimuth: 40 * DEG,
  elevation: 30 * DEG,
  /** Part du carré occupée par une unité de la maquette. */
  scale: 0.385,
  /** Où tombe le centre du socle dans le carré (0 – 1). */
  originX: 0.5,
  originY: 0.65,
} as const;

/** Le socle commun : un disque neutre posé sur une fine platine à la couleur de la section. */
export const PEDESTAL = {
  radius: 1.1,
  height: 0.1,
  plateRadius: 1.17,
  plateHeight: 0.04,
} as const;

/* ------------------------------------------------------------------ Anticipation */

export const RADAR = {
  scope: { radius: 0.92, height: 0.035 },
  rings: [0.3, 0.58, 0.86],
  ringWidth: 0.032,
  /** Ouverture du faisceau, et sa position sur l'image fixe. */
  sweepSpan: 80 * DEG,
  sweepAt: 10 * DEG,
  /** Plots : rayon, angle ; `warn` marque l'unique plot ambre. */
  blips: [
    { r: 0.64, a: -8 * DEG, warn: false },
    { r: 0.44, a: 100 * DEG, warn: false },
    { r: 0.72, a: 170 * DEG, warn: true },
    { r: 0.56, a: -95 * DEG, warn: false },
  ],
  blipRadius: 0.07,
  hub: { radius: 0.15, height: 0.1 },
  mast: { radius: 0.045, top: 0.56 },
  /**
   * Réflecteur d'antenne de veille : un pan de cylindre vertical, creux tourné
   * vers le faisceau, de rayon de courbure `curve` et d'ouverture `span`.
   * `ribs` : nervures, en fraction de l'ouverture ; `feed` : avancée et montée
   * du cornet de la source, depuis le pied du pan.
   */
  reflector: { curve: 0.62, span: 78 * DEG, y0: 0.48, y1: 0.8, frame: 0.015, ribs: [-0.25, 0, 0.25], feed: { reach: 0.34, rise: 0.14, radius: 0.05 } },
} as const;

/**
 * Point du réflecteur, antenne pointée vers l'angle `a` : `phi` parcourt
 * l'ouverture (0 au milieu du pan), `y` la hauteur.
 */
export function reflectorPoint(a: number, phi: number, y: number): [number, number, number] {
  return antennaPoint(a, RADAR.reflector.curve * (1 - Math.cos(phi)), y, RADAR.reflector.curve * Math.sin(phi));
}

/** Passe du repère de l'antenne (+x vers le faisceau) à celui de la maquette. */
export function antennaPoint(a: number, x: number, y: number, z: number): [number, number, number] {
  return [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)];
}

/* ---------------------------------------------------------------------- Capacité */

export interface BoxSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

export const CAMP = {
  hospital: { x0: -0.72, x1: 0.08, y0: 0, y1: 0.6, z0: -0.64, z1: -0.08 } satisfies BoxSpec,
  /** Dalle de toit, en léger débord. */
  roof: { x0: -0.76, x1: 0.12, y0: 0.6, y1: 0.67, z0: -0.68, z1: -0.04 } satisfies BoxSpec,
  /** Croix sur la façade tournée vers l'observateur (z = hospital.z1). */
  cross: { x: -0.32, y: 0.33, arm: 0.17, bar: 0.058 },
  /** Baies de la façade latérale (x = hospital.x1) : bandes verticales, en z. */
  windows: { z: [-0.5, -0.3], width: 0.1, y0: 0.2, y1: 0.46 },
  /** Tente : un prisme, faîtage dans l'axe z. */
  tent: { x0: 0.3, x1: 0.88, z0: -0.44, z1: 0.14, height: 0.42, door: { half: 0.1, height: 0.25 } },
  crates: [
    { x0: -0.82, x1: -0.54, y0: 0, y1: 0.27, z0: 0.2, z1: 0.48 },
    { x0: -0.5, x1: -0.23, y0: 0, y1: 0.27, z0: 0.3, z1: 0.57 },
  ] satisfies BoxSpec[],
  /** La caisse du dessus, à la couleur de la section. */
  crateTop: { x0: -0.69, x1: -0.42, y0: 0.27, y1: 0.53, z0: 0.27, z1: 0.54 } satisfies BoxSpec,
  helipad: { x: 0.4, z: 0.55, radius: 0.27, width: 0.034, h: 0.1 },
  /** Fanion, à l'angle du toit : hampe de `base` à `top`, flamme de longueur `fly`. */
  flag: { x: -0.56, z: -0.5, base: 0.67, top: 1.0, fly: 0.24, hoist: 0.15 },
} as const;

/* -------------------------------------------------------------------- Opérations */

export type TileTone = "plain" | "soft" | "section" | "sectionSoft" | "alert";

export const MOSAIC = {
  pitch: 0.5,
  tile: 0.43,
  /** Tuiles par rangées de z croissant (du fond vers l'avant), x croissant. */
  tiles: [
    [
      { h: 0.1, tone: "plain" },
      { h: 0.16, tone: "soft" },
      { h: 0.26, tone: "section" },
    ],
    [
      { h: 0.14, tone: "soft" },
      { h: 0.38, tone: "alert" },
      { h: 0.1, tone: "plain" },
    ],
    [
      { h: 0.2, tone: "sectionSoft" },
      { h: 0.1, tone: "plain" },
      { h: 0.13, tone: "soft" },
    ],
  ] as { h: number; tone: TileTone }[][],
  /** La tuile la plus chaude : celle que désigne le repère. */
  hot: { i: 1, j: 1 },
  /** Repère : pointe à `gap` au-dessus de la tuile, tête de rayon `head` à `rise` de la pointe. */
  pin: { gap: 0.13, rise: 0.47, head: 0.235, dot: 0.09 },
  pulse: { from: 0.14, to: 0.62, width: 0.03 },
} as const;

/* -------------------------------------------------------------------- Simulation */

export const SANDBOX = {
  /** Le cube de verre : demi-côté, et hauteur de sa base au-dessus du socle. */
  half: 0.5,
  lift: 0.07,
  edge: 0.03,
  /** Relief : altitudes d'une grille 4 × 4, rangées du fond vers l'avant. */
  terrain: {
    half: 0.43,
    base: 0.05,
    heights: [
      [0.3, 0.4, 0.24, 0.12],
      [0.25, 0.31, 0.16, 0.07],
      [0.13, 0.15, 0.08, 0.05],
      [0.07, 0.07, 0.05, 0.04],
    ],
  },
  /** Panache : point d'émission, hauteur de montée, dérive sous le vent (vers −x). */
  plume: { x: 0.16, z: 0.12, y: 0.14, rise: 0.74, drift: 0.34, from: 0.045, to: 0.15 },
  /** Anneau d'orbite : centre à mi-hauteur du cube, plan incliné. */
  orbit: { radius: 0.93, y: 0.57, tiltX: -8 * DEG, tiltZ: -18 * DEG, tube: 0.016, bead: 0.065, beadAt: 62 * DEG },
} as const;

/**
 * Point de l'anneau d'orbite à l'angle `phi`. L'anneau est un cercle horizontal
 * basculé autour de z puis de x — l'ordre même des rotations de la scène.
 */
export function orbitPoint(phi: number): [number, number, number] {
  const { radius, y, tiltX, tiltZ } = SANDBOX.orbit;
  const x = radius * Math.cos(phi);
  const z = radius * Math.sin(phi);
  const y1 = x * Math.sin(tiltZ);
  return [x * Math.cos(tiltZ), y + y1 * Math.cos(tiltX) - z * Math.sin(tiltX), y1 * Math.sin(tiltX) + z * Math.cos(tiltX)];
}
