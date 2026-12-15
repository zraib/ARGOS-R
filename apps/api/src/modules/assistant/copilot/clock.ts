// ============================================================================
// IRIS — Copilot · heure locale du poste qui pose la question
//
// Dans le navigateur, « aujourd'hui », « l'heure de pointe » ou « 06:42 » se
// lisaient à l'heure du poste. Le serveur, lui, tourne souvent en UTC : dès
// que le poste n'y est pas, « aujourd'hui » commencerait à la mauvaise heure.
// La question arrive donc avec le fuseau du poste (`Africa/Casablanca` par
// défaut), et chaque calcul d'heure locale passe par ces fonctions.
//
// Le fuseau est posé le temps d'UNE interprétation (`inZone`), qui est
// synchrone de bout en bout : deux questions ne peuvent pas se croiser.
// ============================================================================

export const DEFAULT_TIME_ZONE = "Africa/Casablanca";

let current = DEFAULT_TIME_ZONE;

/** Un nom de fuseau IANA que ce serveur sait lire, sinon le fuseau par défaut. */
export function readTimeZone(tz: unknown): string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** Exécute `fn` à l'heure du fuseau `tz`. */
export function inZone<T>(tz: string, fn: () => T): T {
  const before = current;
  current = readTimeZone(tz);
  try {
    return fn();
  } finally {
    current = before;
  }
}

/** Le fuseau de l'interprétation en cours. */
export function zone(): string {
  return current;
}

/** Les champs d'une date, lus dans le fuseau en cours. */
function partsOf(ms: number): { y: number; mo: number; d: number; h: number; mi: number; s: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: current,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: n("year"), mo: n("month"), d: n("day"), h: n("hour"), mi: n("minute"), s: n("second") };
}

/** Décalage du fuseau en cours à cet instant, en millisecondes (heure locale − UTC). */
function offsetAt(ms: number): number {
  const p = partsOf(ms);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** L'heure (0–23) de cet instant, dans le fuseau en cours. */
export function localHour(ms: number): number {
  return partsOf(ms).h;
}

/**
 * L'instant de `h:mm` le jour de `ms` décalé de `dayOffset` jours, dans le
 * fuseau en cours (0 h 00 avec les valeurs par défaut : le minuit local).
 */
export function localTimeOn(ms: number, dayOffset = 0, h = 0, mm = 0): number {
  const p = partsOf(ms);
  const guess = Date.UTC(p.y, p.mo - 1, p.d + dayOffset, h, mm, 0);
  // Deux passes : le décalage peut changer entre l'instant de départ et la cible (heure d'été).
  const first = guess - offsetAt(guess);
  return guess - offsetAt(first);
}
