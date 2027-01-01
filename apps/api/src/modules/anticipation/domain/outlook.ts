// ============================================================================
// IRIS — le tableau de vigilance : aléa × lieu × jour (domaine pur)
//
// Trois sources (météo des provinces, oueds, séismes) donnent des constats ;
// ce fichier les range par province, puis par région, sur sept jours. Une
// région prend le niveau de sa province la plus exposée, et le nomme : « orange,
// Chefchaouen, jeudi, 74 mm » se vérifie et se contredit, « risque élevé » non.
//
// Un séisme ne se prévoit pas : il ne compte que pour le jour même. Une source
// muette rend des cases vides, jamais des cases vertes.
// ============================================================================

import { HAZARDS, THRESHOLDS, highest, levelOf, weatherFindings, type DayWeather, type Finding, type HazardKind, type Measure, type WatchLevel } from "@/modules/anticipation/domain/hazards";
import { recentQuakes, strongestFelt, type Quake } from "@/modules/anticipation/domain/quakes";
import { POPULATION_2024, isWooded, nearestProvince, type ProvincePoint } from "@/modules/anticipation/domain/territory";

/** Jours couverts, aujourd'hui compris. */
export const WATCH_DAYS = 7;

/** Un niveau par jour couvert ; `null` : pas de donnée. */
export type DayLevels = (WatchLevel | null)[];

/** La prévision météo d'une province. */
export interface ProvinceWeather {
  province: string;
  days: DayWeather[];
}

/** Seuils propres à un point de rivière, dans l'unité de sa série. */
export interface RiverSteps {
  yellow: number;
  orange: number;
  red: number | null;
}

/** Un point de rivière suivi et sa prévision jour par jour. */
export interface RiverOutlook {
  id: string;
  /** « Oued Ouergha — barrage Al Wahda (aval) » */
  site: string;
  ll: [number, number];
  /** Unité de la série : mètres cubes par seconde ou mètres. */
  unit: "m3/s" | "m" | "unknown";
  /** Absents quand l'historique ne permet pas de conclure. */
  steps: RiverSteps | null;
  days: { date: string; value: number }[];
  /** Le niveau donné par la source elle-même, et son pic s'il est connu, quand elle n'a pas de série par jour. */
  stated: { level: WatchLevel; value: number | null } | null;
}

/** Ce que les sources ont rendu ; `null` : la source n'a rien pu donner. */
export interface Feeds {
  weather: readonly ProvinceWeather[] | null;
  rivers: readonly RiverOutlook[] | null;
  quakes: readonly Quake[] | null;
}

/** Le constat qui fait le niveau d'un aléa : où, quand, combien. */
export interface Peak {
  /** Le jour de la valeur la plus forte (AAAA-MM-JJ). */
  date: string;
  /** Le premier jour où ce niveau est atteint : d'ici là, il faut être prêt. */
  from: string;
  /** La province concernée. */
  province: string;
  /** Le point de rivière ou l'épicentre, quand il y en a un. */
  site?: string;
  measure: Measure;
  /** `null` : la source donne un niveau sans le chiffre. */
  value: number | null;
  /** L'unité d'un oued : débit ou hauteur. Les autres mesures ont la leur. */
  unit?: "m3/s" | "m";
}

/** Un aléa dans une région, sur sept jours. */
export interface HazardOutlook {
  hazard: HazardKind;
  /** Le plus haut niveau de la période ; `null` : aucune donnée. */
  level: WatchLevel | null;
  /** Un niveau par jour, dans l'ordre de `days`. */
  days: DayLevels;
  /** Ce qui fait ce niveau ; absent quand tout est vert ou inconnu. */
  peak: Peak | null;
}

/** Une région sur sept jours. */
export interface RegionOutlook {
  region: string;
  /** Population légale de 2024. */
  population: number;
  level: WatchLevel | null;
  days: DayLevels;
  hazards: HazardOutlook[];
}

/** Une province sur sept jours : ce que la carte dessine. */
export interface ProvinceOutlook {
  province: string;
  region: string;
  ll: [number, number];
  days: DayLevels;
  /** Les seuls aléas au-dessus du vert. */
  alerts: { hazard: HazardKind; days: DayLevels }[];
}

export interface WatchBoard {
  /** Les jours couverts (AAAA-MM-JJ), aujourd'hui en tête. */
  days: string[];
  regions: RegionOutlook[];
  provinces: ProvinceOutlook[];
}

/** Les jours couverts à partir d'une date, à l'heure légale du pays. */
export function watchDays(now: Date, timeZone = "Africa/Casablanca"): string[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: WATCH_DAYS }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}

/** Le niveau d'un débit ou d'une hauteur d'après les seuils du point. */
export function riverLevel(value: number, steps: RiverSteps | null): WatchLevel | null {
  return steps && levelOf(value, { yellow: steps.yellow, orange: steps.orange, red: steps.red ?? Infinity });
}

interface Cell {
  level: WatchLevel;
  measure: Measure;
  value: number | null;
  site?: string;
  unit?: Peak["unit"];
}

/** De quoi classer deux valeurs d'une même mesure : le froid est d'autant plus fort qu'il est bas. */
const strength = (c: Cell): number => (c.measure === "tmin" ? -(c.value ?? 0) : (c.value ?? 0));

/** Province → aléa → jour → le constat le plus grave. */
type Grid = Map<string, Map<HazardKind, (Cell | null)[]>>;

function fill(feeds: Feeds, provinces: readonly ProvincePoint[], days: readonly string[], now: Date): Grid {
  const grid: Grid = new Map(provinces.map((p) => [p.name, new Map()]));
  const put = (province: string, day: number, f: Omit<Finding, "value"> & { value: number | null }, at: Pick<Cell, "site" | "unit"> = {}) => {
    const byHazard = grid.get(province);
    if (!byHazard || day < 0) return;
    const row = byHazard.get(f.hazard) ?? days.map(() => null);
    byHazard.set(f.hazard, row);
    const held = row[day];
    if (!held || f.level > held.level) row[day] = { level: f.level, measure: f.measure, value: f.value, ...at };
  };
  const regionOf = new Map(provinces.map((p) => [p.name, p.region]));
  for (const w of feeds.weather ?? []) {
    const wooded = isWooded(regionOf.get(w.province) ?? "");
    for (const d of w.days) for (const f of weatherFindings(d, wooded)) put(w.province, days.indexOf(d.date), f);
  }
  for (const r of feeds.rivers ?? []) {
    const province = nearestProvince(r.ll, provinces)?.name;
    if (!province) continue;
    const dated = r.days.flatMap((d) => {
      const level = riverLevel(d.value, r.steps);
      return level === null ? [] : [{ day: days.indexOf(d.date), level, value: d.value }];
    });
    const at = { site: r.site, ...(r.unit === "unknown" ? {} : { unit: r.unit }) };
    for (const d of dated) put(province, d.day, { hazard: "flood", measure: "discharge", value: d.value, level: d.level }, at);
    if (dated.length === 0 && r.stated) put(province, 0, { hazard: "flood", measure: "discharge", ...r.stated }, at);
  }
  if (feeds.quakes) {
    const felt = recentQuakes(feeds.quakes, now);
    for (const p of provinces) {
      const s = strongestFelt(p, felt);
      const level = levelOf(s?.intensity ?? 1, THRESHOLDS.intensity)!;
      put(p.name, 0, { hazard: "quake", measure: "intensity", value: s?.intensity ?? 1, level }, s ? { site: s.quake.place } : {});
    }
  }
  return grid;
}

/** Le tableau complet : les provinces pour la carte, les régions pour la conduite. */
export function watchBoard(feeds: Feeds, provinces: readonly ProvincePoint[], now: Date): WatchBoard {
  const days = watchDays(now);
  const grid = fill(feeds, provinces, days, now);
  const rows = (names: readonly string[], hazard: HazardKind) => names.map((n) => ({ province: n, row: grid.get(n)?.get(hazard) }));
  const perDay = (lists: readonly (readonly (WatchLevel | null)[])[]) => days.map((_, i) => highest(lists.map((l) => l[i])));

  const regions = [...new Set(provinces.map((p) => p.region))].map((region): RegionOutlook => {
    const names = provinces.filter((p) => p.region === region).map((p) => p.name);
    const hazards = HAZARDS.filter((h) => h !== "fire" || isWooded(region)).map((hazard): HazardOutlook => {
      const cells = rows(names, hazard);
      const levels = days.map((_, i) => highest(cells.map((c) => c.row?.[i]?.level ?? null)));
      const level = highest(levels);
      let peak: Peak | null = null;
      if (level !== null && level > 1) {
        // La valeur la plus forte de la période, parmi les constats de ce niveau ; à égalité, la première.
        const held = cells
          .flatMap((c) => days.flatMap((_, day) => (c.row?.[day]?.level === level ? [{ province: c.province, day, cell: c.row[day]! }] : [])))
          .sort((a, b) => strength(b.cell) - strength(a.cell) || a.day - b.day)[0];
        const { level: _level, ...cell } = held.cell;
        peak = { date: days[held.day], from: days[levels.indexOf(level)], province: held.province, ...cell };
      }
      return { hazard, level, days: levels, peak };
    });
    return { region, population: POPULATION_2024[region] ?? 0, level: highest(hazards.map((h) => h.level)), days: perDay(hazards.map((h) => h.days)), hazards };
  });

  const points = provinces.map((p): ProvinceOutlook => {
    const held = HAZARDS.flatMap((hazard) => {
      const row = grid.get(p.name)?.get(hazard);
      return row ? [{ hazard, days: row.map((c) => c?.level ?? null) }] : [];
    });
    return { province: p.name, region: p.region, ll: p.ll, days: perDay(held.map((h) => h.days)), alerts: held.filter((h) => (highest(h.days) ?? 1) > 1) };
  });

  // La plus exposée d'abord ; à niveau égal, celle qui a le plus d'aléas élevés, puis la plus peuplée.
  const weight = (r: RegionOutlook) => r.hazards.reduce((n, h) => n + (h.level ?? 1) ** 3, 0);
  regions.sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || weight(b) - weight(a) || b.population - a.population);
  return { days, regions, provinces: points };
}
