// ============================================================================
// IRIS — l'intensité d'un séisme, d'après sa magnitude et la distance au foyer
// (ADR 0104)
//
// L'équation d'Allen, Wald et Worden (2012, « Intensity attenuation for active
// crustal regions », Journal of Seismology 16, 409-433), dans sa forme en
// distance au foyer : celle que ses auteurs destinent à l'alerte, quand on ne
// connaît d'un séisme que sa magnitude et son foyer.
//
//   I = c0 + c1·M + c2·ln √(R² + Rm²)  [+ c4·ln(R / 50) au-delà de 50 km]
//   Rm = m1 + m2·e^(M − 5)
//
// `R` est la distance au foyer, en kilomètres. Ajustée sur des séismes de
// magnitude 5,0 à 7,9, jusqu'à 300 km. Le serveur porte les mêmes constantes
// pour la veille (`anticipation/domain/quakes.ts`) : un même séisme a la même
// intensité dans la veille et dans la simulation, et les deux suites d'essais
// attendent les mêmes nombres.
//
// C'est une médiane pour un sol moyen et un foyer réduit à un point. Ce qu'on
// observe s'en écarte d'environ un degré, davantage au ras de la faille.
// Pur.
// ============================================================================

const IPE = { c0: 2.085, c1: 1.428, c2: -1.402, c4: 0.078, m1: -0.209, m2: 2.042 } as const;
/** L'écart type publié avec l'équation : `s1 + s2 / (1 + (R / s3)²)`. */
const SIGMA = { s1: 0.82, s2: 0.37, s3: 22.9 } as const;

/** Un foyer plus haut que cela est compté à cette profondeur, comme dans la veille. */
export const MIN_DEPTH_KM = 5;

/** L'équation a été ajustée jusqu'à cette distance : plus loin, elle extrapole, et l'écran dit « plus de 300 km » plutôt qu'un chiffre. */
export const FITTED_KM = 300;

/** Ce que l'équation sait dire : les bornes du registre des scénarios pour un séisme. */
export const QUAKE_BOUNDS = { magnitude: [5, 7.9], depthKm: [5, 200] } as const;

/**
 * La distance à vol d'oiseau entre deux points [lng, lat], en kilomètres, sur
 * la sphère : la formule que le serveur emploie dans la veille (`kmBetween`).
 * À un dixième de degré d'intensité près, une autre approximation de la
 * distance suffirait à faire dire deux choses au même séisme.
 */
export function kmBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** La distance au foyer d'un point à `km` de l'épicentre. */
export function focalKm(depthKm: number, km: number): number {
  return Math.hypot(Math.max(0, km), Math.max(MIN_DEPTH_KM, Number.isFinite(depthKm) ? depthKm : 0));
}

/** L'intensité que donne l'équation, sans arrondi ni borne. */
export function rawIntensity(mag: number, depthKm: number, km: number): number {
  const r = focalKm(depthKm, km);
  const rm = IPE.m1 + IPE.m2 * Math.exp(mag - 5);
  return IPE.c0 + IPE.c1 * mag + IPE.c2 * Math.log(Math.hypot(r, rm)) + (r > 50 ? IPE.c4 * Math.log(r / 50) : 0);
}

/** Intensité estimée à `km` de l'épicentre : de 1 à 10, au dixième. */
export function intensityAt(mag: number, depthKm: number, km: number): number {
  return Math.round(Math.min(10, Math.max(1, rawIntensity(mag, depthKm, km))) * 10) / 10;
}

/** De combien l'observation s'écarte de l'estimation, à cette distance de l'épicentre (un écart type, en degrés). */
export function spreadAt(depthKm: number, km: number): number {
  return SIGMA.s1 + SIGMA.s2 / (1 + (focalKm(depthKm, km) / SIGMA.s3) ** 2);
}

/**
 * L'intensité d'une secousse forte : un écart type au-dessus de la médiane, ce
 * qu'un lieu sur six dépasse. C'est l'hypothèse défavorable d'une estimation,
 * pas un autre séisme (ADR 0106).
 */
export function strongIntensity(mag: number, depthKm: number, km: number): number {
  return rawIntensity(mag, depthKm, km) + spreadAt(depthKm, km);
}

/**
 * La plus forte réplique qu'on attend d'un séisme : en moyenne 1,2 de moins
 * que le choc principal, quelle que soit sa magnitude (loi de Båth, 1965). Une
 * moyenne : des répliques plus fortes ont été observées.
 */
export const BATH_GAP = 1.2;
export const largestAftershock = (mag: number): number => Math.round((mag - BATH_GAP) * 10) / 10;

/**
 * Le degré qu'une intensité désigne. Une intensité se lit en degrés entiers :
 * le degré VI va de 5,5 à 6,5.
 */
export function degreeOf(intensity: number): number {
  return Math.min(12, Math.max(1, Math.round(intensity)));
}

/** Où commence un degré sur l'échelle continue de l'équation. */
export const degreeFloor = (degree: number): number => degree - 0.5;

/**
 * Jusqu'à quelle distance de l'épicentre l'intensité atteint cette valeur, en
 * kilomètres au dixième (0 : nulle part). L'intensité ne fait que baisser avec
 * la distance : la portée se cherche en coupant l'intervalle en deux.
 */
export function reachKm(mag: number, depthKm: number, intensity: number): number {
  if (rawIntensity(mag, depthKm, 0) < intensity) return 0;
  let near = 0;
  let far = 2000;
  if (rawIntensity(mag, depthKm, far) >= intensity) return far;
  while (far - near > 0.02) {
    const mid = (near + far) / 2;
    if (rawIntensity(mag, depthKm, mid) >= intensity) near = mid;
    else far = mid;
  }
  return Math.round(((near + far) / 2) * 10) / 10;
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;
/** Un degré s'écrit en chiffres romains, dans toutes les langues de l'écran. */
export const roman = (degree: number): string => ROMAN[Math.min(12, Math.max(1, Math.round(degree)))];

/**
 * Le séisme d'Al Haouz du 8 septembre 2023, tel que l'USGS l'a publié : il
 * sert à confronter l'équation à ce qui s'est passé. Les degrés sont ceux de
 * son bilan ville par ville (PAGER).
 */
export const AL_HAOUZ_2023 = {
  epicentre: [-8.407, 31.073] as [number, number],
  magnitude: 6.8,
  depthKm: 19,
  published: [
    { town: "Marrakech", ll: [-7.99, 31.63] as [number, number], degree: 6 },
    { town: "Taroudant", ll: [-8.88, 30.47] as [number, number], degree: 6 },
    { town: "Ouarzazate", ll: [-6.91, 30.92] as [number, number], degree: 6 },
    { town: "Agadir", ll: [-9.6, 30.42] as [number, number], degree: 5 },
    { town: "Safi", ll: [-9.24, 32.3] as [number, number], degree: 5 },
    { town: "Beni Mellal", ll: [-6.35, 32.34] as [number, number], degree: 5 },
    { town: "Casablanca", ll: [-7.59, 33.57] as [number, number], degree: 4 },
  ],
} as const;
