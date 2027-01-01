// ============================================================================
// IRIS — les aléas suivis et leurs niveaux de vigilance (domaine pur)
//
// Un niveau n'est jamais une impression : c'est une MESURE (pluie en 24 heures,
// rafale, débit d'un oued, intensité d'un séisme) comparée à trois seuils. Les
// quatre niveaux sont ceux de la vigilance météorologique nationale : vert,
// jaune, orange, rouge.
//
// D'où viennent les seuils (ADR 0083) :
//   - pluie, rafales, neige, chaleur : les valeurs que la Direction Générale de
//     la Météorologie annonce dans ses bulletins orange et rouges ;
//   - crue : les seuils du point de rivière lui-même (`FloodService`) ;
//   - séisme : l'intensité estimée au chef-lieu (`quakes.ts`) ;
//   - feu de forêt : la règle des trois trente (30 °C, 30 % d'humidité, 30 km/h).
//
// Une valeur absente rend `null` : « pas de donnée » n'est pas « vert ».
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

/** Les aléas suivis, dans l'ordre d'affichage. */
export const HAZARDS = ["quake", "flood", "rain", "wind", "cold", "heat", "fire"] as const;
export type HazardKind = (typeof HAZARDS)[number];

/** Vigilance : 1 vert, 2 jaune, 3 orange, 4 rouge. */
export type WatchLevel = 1 | 2 | 3 | 4;

/** Ce qui est mesuré, et dans quelle unité. */
export const MEASURES = ["rain", "gust", "tmax", "tmin", "snow", "discharge", "intensity", "fire"] as const;
export type Measure = (typeof MEASURES)[number];

/** À partir de quelle valeur le niveau devient jaune, orange, rouge. */
export interface Steps {
  yellow: number;
  orange: number;
  red: number;
  /** Le danger croît quand la valeur baisse (le froid). */
  falling?: boolean;
}

/** Seuils de la station, par mesure. La crue a les siens, point par point. */
export const THRESHOLDS = {
  /** Pluie en 24 heures (mm). */
  rain: { yellow: 30, orange: 50, red: 90 },
  /** Rafale maximale (km/h). */
  gust: { yellow: 70, orange: 85, red: 100 },
  /** Température maximale (°C). */
  tmax: { yellow: 38, orange: 42, red: 46 },
  /** Température minimale (°C). */
  tmin: { yellow: 0, orange: -5, red: -10, falling: true },
  /** Neige fraîche en 24 heures (cm). */
  snow: { yellow: 5, orange: 20, red: 35 },
  /**
   * Intensité estimée au chef-lieu. Une intensité se lit en degrés entiers, et
   * un degré commence un demi-degré sous son chiffre : IV (ressenti par la
   * plupart) à 3,5, VI (premiers dégâts) à 5,5, VIII (dégâts lourds) à 7,5.
   */
  intensity: { yellow: 3.5, orange: 5.5, red: 7.5 },
  /** Les trois conditions de la règle des trente, plus chacune de celles qui sont nettement dépassées. */
  fire: { yellow: 3, orange: 4, red: 6 },
} as const satisfies Partial<Record<Measure, Steps>>;

/** Le niveau d'une valeur, `null` quand elle manque. */
export function levelOf(value: number | null | undefined, s: Steps): WatchLevel | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const past = (at: number) => (s.falling ? value <= at : value >= at);
  return past(s.red) ? 4 : past(s.orange) ? 3 : past(s.yellow) ? 2 : 1;
}

/** Le plus haut des niveaux connus ; `null` si aucun ne l'est. */
export function highest(levels: readonly (WatchLevel | null)[]): WatchLevel | null {
  const known = levels.filter((l): l is WatchLevel => l !== null);
  return known.length === 0 ? null : (Math.max(...known) as WatchLevel);
}

/** La prévision d'un jour en un lieu. Une valeur que la source ne donne pas est `null`. */
export interface DayWeather {
  /** Date locale (AAAA-MM-JJ). */
  date: string;
  tmax: number | null;
  tmin: number | null;
  /** Pluie en 24 heures (mm). */
  rain: number | null;
  /** Probabilité de pluie (%). */
  rainProb: number | null;
  /** Vent moyen le plus fort (km/h). */
  wind: number | null;
  /** Rafale maximale (km/h). */
  gust: number | null;
  /** Neige fraîche (cm). */
  snow: number | null;
  /** Humidité relative la plus basse du jour (%). */
  humidity: number | null;
}

/** Un constat : ce qui a été mesuré, et le niveau que cela donne. */
export interface Finding {
  hazard: HazardKind;
  measure: Measure;
  value: number;
  level: WatchLevel;
}

/**
 * La règle des trois trente, comptée : 30 °C, 30 % d'humidité, 30 km/h de vent.
 * De 0 à 2, le feu ne part pas partout à la fois. À 3, elles sont réunies ;
 * chaque condition nettement dépassée (38 °C, 15 %, 45 km/h) ajoute 1, jusqu'à
 * 6. Il ne brûle pas sous la pluie : à partir de 2 mm, le compte est nul.
 */
export function fireConditions(d: DayWeather): number | null {
  if (d.tmax === null || d.humidity === null || d.wind === null) return null;
  if ((d.rain ?? 0) >= 2) return 0;
  const met = Number(d.tmax >= 30) + Number(d.humidity <= 30) + Number(d.wind >= 30);
  return met < 3 ? met : 3 + Number(d.tmax >= 38) + Number(d.humidity <= 15) + Number(d.wind >= 45);
}

/** Les constats d'un jour de météo. `wooded` : le lieu porte des forêts, le feu y est suivi. */
export function weatherFindings(d: DayWeather, wooded: boolean): Finding[] {
  const out: Finding[] = [];
  const add = (hazard: HazardKind, measure: keyof typeof THRESHOLDS, value: number | null) => {
    const level = levelOf(value, THRESHOLDS[measure]);
    if (level !== null) out.push({ hazard, measure, value: value!, level });
  };
  add("rain", "rain", d.rain);
  add("wind", "gust", d.gust);
  add("heat", "tmax", d.tmax);
  add("cold", "tmin", d.tmin);
  add("cold", "snow", d.snow);
  if (wooded) add("fire", "fire", fireConditions(d));
  return out;
}

/** Le constat le plus grave ; à niveau égal, le premier. */
export function worst(findings: readonly Finding[]): Finding | null {
  return findings.reduce<Finding | null>((w, f) => (w === null || f.level > w.level ? f : w), null);
}
