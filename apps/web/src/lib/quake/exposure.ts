// ============================================================================
// IRIS — la population qu'un séisme expose, commune par commune (ADR 0106)
//
// Chaque commune du Royaume porte ses habitants au recensement de 2024 (RGPH,
// Haut-Commissariat au Plan). On lit l'intensité à son centre, et on compte ses
// habitants au degré que l'équation y donne : c'est le tableau d'exposition des
// services sismologiques, à la maille de la commune.
//
// Deux lectures du même séisme. La médiane : ce que l'équation attend. La
// secousse forte : un écart type au-dessus, ce qu'un lieu sur six dépasse. Au
// ras de la faille d'Al Haouz (2023), c'est la seconde qui s'est produite ; au
// loin, la première. L'écart entre les deux est l'incertitude de l'estimation,
// et il se lit en habitants.
//
// Ni morts ni blessés : la méthode publiée qui les tire de l'exposition (PAGER)
// varie d'un facteur 70 pour un degré d'intensité. Le bilan d'un scénario se
// pose ; ce tableau, et les séismes connus rejoués de la même façon, donnent de
// quoi le poser.
// Pur.
// ============================================================================

import { FITTED_KM, degreeFloor, degreeOf, intensityAt, kmBetween, rawIntensity, strongIntensity } from "@/lib/quake/intensity";
import { DAMAGE_DEGREE, type QuakeRun } from "@/lib/quake/result";

/** Une commune et ses habitants. */
export interface Settlement {
  v: string;
  province: string;
  region: string;
  ll: [number, number];
  pop: number;
}

/** Le premier degré compté : V, où la secousse fait peur et déplace les objets. */
export const EXPOSED_FROM = 5;
/** Le dernier : au-delà, l'échelle ne distingue plus ce que l'équation sait dire. */
const EXPOSED_TO = 9;

/** Les habitants à un degré et au-dessus. */
export interface ExposureRow {
  degree: number;
  /** D'après la médiane de l'équation. */
  people: number;
  /** Si la secousse est forte : un écart type au-dessus. */
  strong: number;
}

/** Une commune secouée. */
export interface ShakenCommune {
  id: string;
  name: string;
  province: string;
  region: string;
  ll: [number, number];
  km: number;
  intensity: number;
  degree: number;
  pop: number;
}

/** Ce qu'un séisme expose. */
export interface Exposure {
  /** Du degré V au plus fort atteint : les habitants à ce degré et au-dessus. */
  rows: ExposureRow[];
  /** Les communes au degré V et plus, de la plus secouée à la moins secouée ; à degré égal, la plus peuplée d'abord. */
  communes: ShakenCommune[];
  /** Les habitants des communes lues : au-delà de la distance où l'équation est ajustée, une commune n'est pas comptée. */
  read: number;
}

const clampDegree = (raw: number): number => Math.min(EXPOSED_TO, degreeOf(raw));

/** Ce que ce séisme expose parmi ces communes. */
export function exposureOf(run: QuakeRun, settlements: readonly Settlement[]): Exposure {
  const { magnitude, depthKm } = run.setup;
  const median = new Map<number, number>();
  const strong = new Map<number, number>();
  const communes: ShakenCommune[] = [];
  let read = 0;
  for (const s of settlements) {
    if (!(s.pop > 0)) continue;
    const km = kmBetween(run.epicentre, s.ll);
    if (km > FITTED_KM) continue;
    read += s.pop;
    const raw = rawIntensity(magnitude, depthKm, km);
    const high = strongIntensity(magnitude, depthKm, km);
    if (high >= degreeFloor(EXPOSED_FROM)) strong.set(clampDegree(high), (strong.get(clampDegree(high)) ?? 0) + s.pop);
    if (raw < degreeFloor(EXPOSED_FROM)) continue;
    const degree = clampDegree(raw);
    median.set(degree, (median.get(degree) ?? 0) + s.pop);
    communes.push({ id: `c:${s.v}`, name: s.v, province: s.province, region: s.region, ll: s.ll, km: Math.round(km), intensity: intensityAt(magnitude, depthKm, km), degree, pop: s.pop });
  }
  const rows: ExposureRow[] = [];
  let people = 0;
  let high = 0;
  for (let degree = EXPOSED_TO; degree >= EXPOSED_FROM; degree--) {
    people += median.get(degree) ?? 0;
    high += strong.get(degree) ?? 0;
    if (people > 0 || high > 0) rows.push({ degree, people, strong: high });
  }
  communes.sort((a, b) => b.degree - a.degree || b.pop - a.pop || b.intensity - a.intensity || a.name.localeCompare(b.name, "fr"));
  return { rows: rows.reverse(), communes, read };
}

/** Les habitants à ce degré et au-dessus ; rien si le séisme ne l'atteint nulle part. */
export function exposedFrom(exposure: Exposure, degree: number): ExposureRow {
  return exposure.rows.find((r) => r.degree === degree) ?? { degree, people: 0, strong: 0 };
}

/** Les habitants de la zone des dégâts (degré VI et plus), d'après la médiane : ce que la fiche garde comme population exposée. */
export const exposedToDamage = (exposure: Exposure): number => exposedFrom(exposure, DAMAGE_DEGREE).people;
