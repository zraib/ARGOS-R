// ============================================================================
// IRIS — ce qu'un séisme a pu toucher, et ce qui peut suivre (domaine pur)
//
// Un séisme ne se prévoit pas. Deux choses se calculent pourtant, avec des
// formules publiées et connues :
//   - l'INTENSITÉ ressentie à une distance donnée, d'après la magnitude et la
//     profondeur du foyer (Allen, Wald et Worden, 2012 ; ADR 0104). C'est une
//     estimation pour un terrain moyen : la valeur observée varie d'un degré
//     selon le sol ;
//   - la probabilité de RÉPLIQUES, d'après la magnitude et le temps écoulé
//     (Reasenberg et Jones, 1989, paramètres génériques).
//
// Ces deux estimations disent où chercher et combien de temps rester prudent.
// Elles ne remplacent ni un relevé de terrain, ni l'avis de l'institut national
// de géophysique.
// ============================================================================

import { kmBetween, type ProvincePoint } from "@/modules/anticipation/domain/territory";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Combien de temps un séisme pèse sur la vigilance de sa région, en heures. */
export const QUAKE_WATCH_HOURS = 72;
/** La période couverte par le suivi, en jours. */
export const QUAKE_WINDOW_DAYS = 30;
/** En dessous, on ne calcule pas de répliques : la suite n'aurait rien d'utile à dire. */
export const AFTERSHOCK_MIN_MAG = 4;

/** Un séisme tel que le suivi le reçoit de la source. */
export interface Quake {
  id: string;
  /** Heure d'origine (ISO 8601). */
  time: string;
  mag: number;
  /** Profondeur en kilomètres. */
  depth: number;
  /** Lieu nommé par la source. */
  place: string;
  /** [lng, lat] */
  ll: [number, number];
}

/**
 * L'équation d'Allen, Wald et Worden (2012, « Intensity attenuation for active
 * crustal regions », Journal of Seismology 16, 409-433), dans sa forme en
 * distance au foyer : celle qu'ils destinent à l'alerte, quand on ne connaît
 * du séisme que sa magnitude et son foyer.
 *
 *   I = c0 + c1·M + c2·ln √(R² + Rm²)  [+ c4·ln(R / 50) au-delà de 50 km]
 *   Rm = m1 + m2·e^(M − 5)
 *
 * `R` est la distance au foyer, en kilomètres. Ajustée sur des séismes de
 * magnitude 5,0 à 7,9, jusqu'à 300 km. Les mêmes constantes sont écrites sur le
 * poste (`lib/quake/intensity.ts`), qui joue les scénarios : un même séisme a
 * la même intensité dans la veille et dans la simulation.
 */
const IPE = { c0: 2.085, c1: 1.428, c2: -1.402, c4: 0.078, m1: -0.209, m2: 2.042 } as const;

/**
 * Un foyer annoncé plus haut que cela est compté à cette profondeur. Les
 * sources donnent zéro ou une valeur fixe quand elles ne savent pas, et sous
 * la magnitude 5 l'équation, prolongée, s'emballe au ras du foyer.
 */
export const MIN_DEPTH_KM = 5;

/** L'intensité que donne l'équation, sans arrondi ni borne. */
function rawIntensity(mag: number, depthKm: number, km: number): number {
  const r = Math.hypot(Math.max(0, km), Math.max(MIN_DEPTH_KM, Number.isFinite(depthKm) ? depthKm : 0));
  const rm = IPE.m1 + IPE.m2 * Math.exp(mag - 5);
  return IPE.c0 + IPE.c1 * mag + IPE.c2 * Math.log(Math.hypot(r, rm)) + (r > 50 ? IPE.c4 * Math.log(r / 50) : 0);
}

/** Intensité estimée (échelle macrosismique) à `km` de l'épicentre d'un séisme de cette magnitude et de cette profondeur : de 1 à 10, au dixième. */
export function intensityAt(mag: number, depthKm: number, km: number): number {
  return Math.round(Math.min(10, Math.max(1, rawIntensity(mag, depthKm, km))) * 10) / 10;
}

/** L'intensité estimée au chef-lieu d'une province. */
export interface ProvinceIntensity {
  province: string;
  region: string;
  km: number;
  intensity: number;
}

/** Les provinces où le séisme a pu être ressenti (intensité 3 et plus), de la plus touchée à la moins touchée. */
export function intensities(quake: Pick<Quake, "mag" | "depth" | "ll">, provinces: readonly ProvincePoint[]): ProvinceIntensity[] {
  return provinces
    .map((p) => {
      // L'intensité se calcule sur la distance exacte ; seul l'affichage l'arrondit au kilomètre.
      const km = kmBetween(quake.ll, p.ll);
      return { province: p.name, region: p.region, km: Math.round(km), intensity: intensityAt(quake.mag, quake.depth, km) };
    })
    .filter((p) => p.intensity >= 3)
    .sort((a, b) => b.intensity - a.intensity || a.km - b.km);
}

/**
 * Jusqu'à quelle distance de l'épicentre l'intensité estimée atteint cette
 * valeur, en kilomètres (0 : nulle part). L'intensité ne fait que baisser avec
 * la distance : la portée se cherche en coupant l'intervalle en deux.
 */
export function reachOf(mag: number, depthKm: number, intensity: number): number {
  if (rawIntensity(mag, depthKm, 0) < intensity) return 0;
  let near = 0;
  let far = 2000;
  if (rawIntensity(mag, depthKm, far) >= intensity) return far;
  while (far - near > 0.25) {
    const mid = (near + far) / 2;
    if (rawIntensity(mag, depthKm, mid) >= intensity) near = mid;
    else far = mid;
  }
  return Math.round((near + far) / 2);
}

/** La probabilité d'au moins une réplique de cette magnitude, à partir de maintenant. */
export interface AftershockOdds {
  /** Magnitude atteinte ou dépassée. */
  mag: number;
  /** Probabilités de 0 à 1, sur un jour, sept jours et trente jours. */
  day: number;
  week: number;
  month: number;
}

/** Paramètres génériques de Reasenberg et Jones (1989). */
const RJ = { a: -1.67, b: 0.91, p: 1.08, c: 0.05 } as const;

/** Nombre attendu de répliques de magnitude ≥ `mag` entre deux instants, en jours après le choc. */
function expected(main: number, mag: number, from: number, to: number): number {
  const rate = 10 ** (RJ.a + RJ.b * (main - mag));
  const at = (t: number) => (t + RJ.c) ** (1 - RJ.p) / (1 - RJ.p);
  return rate * (at(to) - at(from));
}

/**
 * Les répliques à attendre après un séisme, pour les magnitudes qui comptent :
 * 4, 5, 6, et celle du choc lui-même. Vide pour un séisme trop faible.
 */
export function aftershocks(quake: Pick<Quake, "mag" | "time">, now: Date): AftershockOdds[] {
  if (quake.mag < AFTERSHOCK_MIN_MAG) return [];
  const from = Math.max(0, (now.getTime() - Date.parse(quake.time)) / DAY);
  const odds = (mag: number, days: number) => Math.round((1 - Math.exp(-expected(quake.mag, mag, from, from + days))) * 1000) / 1000;
  const mags = [...new Set([4, 5, 6].filter((m) => m < quake.mag).concat(quake.mag))];
  return mags.map((mag) => ({ mag, day: odds(mag, 1), week: odds(mag, 7), month: odds(mag, 30) }));
}

/** Les séismes qui comptent encore pour la vigilance : ceux des dernières 72 heures. */
export function recentQuakes(quakes: readonly Quake[], now: Date): Quake[] {
  const from = now.getTime() - QUAKE_WATCH_HOURS * HOUR;
  return quakes.filter((q) => {
    const t = Date.parse(q.time);
    return t >= from && t <= now.getTime();
  });
}

/** L'intensité la plus forte ressentie au chef-lieu d'une province, et le séisme qui la donne. */
export function strongestFelt(point: Pick<ProvincePoint, "ll">, quakes: readonly Quake[]): { intensity: number; quake: Quake } | null {
  let best: { intensity: number; quake: Quake } | null = null;
  for (const quake of quakes) {
    const intensity = intensityAt(quake.mag, quake.depth, kmBetween(quake.ll, point.ll));
    if (!best || intensity > best.intensity) best = { intensity, quake };
  }
  return best;
}
