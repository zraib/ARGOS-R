// La position du soleil au-dessus d'un abri : formules usuelles de l'almanach
// (déclinaison, équation du temps), justes au degré près — assez pour des ombres.

const RAD = Math.PI / 180;
const DAY = 86_400_000;

export interface SunPosition {
  /** Depuis le nord, dans le sens des aiguilles d'une montre, en radians. */
  azimuth: number;
  /** Au-dessus de l'horizon, en radians ; négatif la nuit. */
  altitude: number;
}

/** `at` : un instant ; `ll` : [longitude, latitude]. */
export function sunPosition(at: Date, [lng, lat]: readonly [number, number]): SunPosition {
  const d = at.getTime() / DAY - 10957.5; // jours depuis J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15 * RAD;
  const h = gmst + lng * RAD - ra;
  const phi = lat * RAD;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
  const azimuth = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(h));
  return { azimuth: (azimuth + 2 * Math.PI) % (2 * Math.PI), altitude };
}

const ZONE = "Africa/Casablanca";
const parts = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });

/** Une date et une heure du jour (10,5 : 10 h 30) telles qu'on les lit au Maroc, quel que soit le fuseau du poste. */
function local(at: Date): { y: number; m: number; d: number; hour: number } {
  const v = Object.fromEntries(parts.formatToParts(at).map((p) => [p.type, Number(p.value)]));
  return { y: v.year, m: v.month, d: v.day, hour: v.hour + v.minute / 60 };
}

/** L'heure qu'il est au Maroc, en heures décimales. */
export const hourInMorocco = (at: Date): number => local(at).hour;

/**
 * Écart à l'heure universelle, en heures. Le Maroc est revenu à l'heure GMT le
 * 20 septembre 2026, après des années à GMT+1 : la règle n'est pas écrite ici,
 * elle vient de la base des fuseaux du poste.
 */
function offset(at: Date): number {
  const v = local(at);
  return Math.round(((Date.UTC(v.y, v.m - 1, v.d) + v.hour * 3_600_000 - Math.floor(at.getTime() / 60_000) * 60_000) / 3_600_000) * 4) / 4;
}
/** Le centre du pays, pour un abri dont la commune n'est pas au référentiel. */
export const DEFAULT_LL: readonly [number, number] = [-7.09, 31.79];

/** L'instant d'une heure du jour (10,5 : 10 h 30) à la date donnée, heure du Maroc. */
export function atHour(day: Date, hour: number): Date {
  const { y, m, d } = local(day);
  return new Date(Date.UTC(y, m - 1, d) + (hour - offset(day)) * 3_600_000);
}

/** Lever et coucher (heures du Maroc, décimales), à cinq minutes près ; `null` si le soleil ne franchit pas l'horizon. */
export function daylight(day: Date, ll: readonly [number, number]): { rise: number; set: number } | null {
  // Le centre du disque est 0,83° sous l'horizon géométrique au lever apparent.
  const up = (h: number) => sunPosition(atHour(day, h), ll).altitude > -0.0145;
  let rise: number | null = null;
  let set: number | null = null;
  for (let m = 5; m <= 24 * 60; m += 5) {
    const was = up((m - 5) / 60);
    const is = up(m / 60);
    if (!was && is) rise = m / 60;
    if (was && !is) set = m / 60;
  }
  return rise !== null && set !== null ? { rise, set } : null;
}
