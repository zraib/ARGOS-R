// ============================================================================
// IRIS — ce qu'un séisme a pu toucher, et ce qui peut suivre (domaine pur)
//
// Un séisme ne se prévoit pas. Deux choses se calculent pourtant, avec des
// formules publiées et connues :
//   - l'INTENSITÉ ressentie à une distance donnée, d'après la magnitude (Bakun
//     et Wentworth, 1997). C'est une estimation pour un terrain moyen : la
//     valeur observée varie d'un degré selon le sol ;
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

/** Intensité estimée (Mercalli modifiée) à `km` de l'épicentre : de 1 à 10, au dixième. */
export function intensityAt(mag: number, km: number): number {
  const raw = 1.68 * mag - 3.29 - 0.0206 * km;
  return Math.round(Math.min(10, Math.max(1, raw)) * 10) / 10;
}

/** L'intensité estimée au chef-lieu d'une province. */
export interface ProvinceIntensity {
  province: string;
  region: string;
  km: number;
  intensity: number;
}

/** Les provinces où le séisme a pu être ressenti (intensité 3 et plus), de la plus touchée à la moins touchée. */
export function intensities(quake: Pick<Quake, "mag" | "ll">, provinces: readonly ProvincePoint[]): ProvinceIntensity[] {
  return provinces
    .map((p) => {
      const km = Math.round(kmBetween(quake.ll, p.ll));
      return { province: p.name, region: p.region, km, intensity: intensityAt(quake.mag, km) };
    })
    .filter((p) => p.intensity >= 3)
    .sort((a, b) => b.intensity - a.intensity || a.km - b.km);
}

/** Jusqu'à quelle distance l'intensité estimée atteint cette valeur, en kilomètres (0 : nulle part). */
export function reachOf(mag: number, intensity: number): number {
  return Math.max(0, Math.round((1.68 * mag - 3.29 - intensity) / 0.0206));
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
    const intensity = intensityAt(quake.mag, kmBetween(quake.ll, point.ll));
    if (!best || intensity > best.intensity) best = { intensity, quake };
  }
  return best;
}
