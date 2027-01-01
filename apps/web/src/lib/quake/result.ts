// ============================================================================
// IRIS — un séisme joué, tel qu'on le lit et tel qu'on l'enregistre (ADR 0104)
//
// Un séisme simulé tient en peu de choses : un épicentre, une magnitude, une
// profondeur. L'équation en tire l'intensité à toute distance ; on en lit les
// zones d'égale intensité, degré par degré, puis ce que chaque zone contient
// des provinces et des capacités de la station.
//
// Le registre des scénarios (ADR 0100) en garde des chiffres nommés avec leur
// unité, le contour de chaque zone, les provinces, les communes et les hôpitaux
// touchés avec leur intensité, et les habitants exposés degré par degré
// (ADR 0106). Ni dégâts ni victimes, que l'équation ne sait pas dire : le bilan
// d'un scénario se pose, il ne se calcule pas.
// Pur.
// ============================================================================

import type { ScenarioResultBody } from "@/lib/api-client";
import type { Exposure } from "@/lib/quake/exposure";
import { FITTED_KM, QUAKE_BOUNDS, degreeFloor, degreeOf, intensityAt, kmBetween, largestAftershock, rawIntensity, reachKm, spreadAt } from "@/lib/quake/intensity";
import type { ScenarioParams } from "@/lib/scenarios";

/** L'hypothèse d'un séisme. `night` ne change pas le calcul : elle dit où sont les gens. */
export interface QuakeSetup {
  magnitude: number;
  depthKm: number;
  night: boolean;
}

export const QUAKE_DEFAULTS: QuakeSetup = { magnitude: 6.5, depthKm: 15, night: false };

/** Le plus faible degré tracé : IV, ressenti par la plupart à l'intérieur. */
export const FIRST_DEGREE = 4;
/** Le degré où les dégâts commencent, et celui où ils deviennent lourds. */
export const DAMAGE_DEGREE = 6;
export const HEAVY_DEGREE = 8;

/** La zone où l'intensité atteint un degré. */
export interface QuakeBand {
  degree: number;
  /** Jusqu'où, depuis l'épicentre (km). */
  radiusKm: number;
  /** La zone dépasse la distance où l'équation a été ajustée : son rayon est celui de cette limite. */
  beyond: boolean;
}

/** Un séisme joué : ce qu'on a supposé, et ce que l'équation en dit. */
export interface QuakeRun {
  epicentre: [number, number];
  setup: QuakeSetup;
  /** L'intensité à l'épicentre. */
  peak: number;
  /** De combien l'observation s'en écarte, en degrés (un écart type). */
  spread: number;
  /** Les zones, du degré le plus fort au plus faible. */
  bands: QuakeBand[];
}

/** Ce que l'équation dit d'un séisme. */
export function computeQuake(epicentre: [number, number], setup: QuakeSetup): QuakeRun {
  const { magnitude, depthKm } = setup;
  const peak = intensityAt(magnitude, depthKm, 0);
  const bands: QuakeBand[] = [];
  for (let degree = degreeOf(rawIntensity(magnitude, depthKm, 0)); degree >= FIRST_DEGREE; degree--) {
    const km = reachKm(magnitude, depthKm, degreeFloor(degree));
    if (km <= 0) continue;
    bands.push({ degree, radiusKm: Math.min(km, FITTED_KM), beyond: km > FITTED_KM });
  }
  return { epicentre: [epicentre[0], epicentre[1]], setup: { ...setup }, peak, spread: Math.round(spreadAt(depthKm, 0) * 10) / 10, bands };
}

/** Jusqu'où va la zone de ce degré ; `null` si le séisme ne l'atteint nulle part. */
export function bandOf(run: QuakeRun, degree: number): QuakeBand | null {
  return run.bands.find((b) => b.degree === degree) ?? null;
}

const EARTH_KM = 6371;
const RAD = Math.PI / 180;

/** Le point à `km` d'un autre dans ce cap (degrés depuis le nord), sur la sphère. */
export function destination(from: [number, number], bearing: number, km: number): [number, number] {
  const d = km / EARTH_KM;
  const t = bearing * RAD;
  const lat1 = from[1] * RAD;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(t));
  const lng2 = from[0] * RAD + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [Math.round((lng2 / RAD) * 1e5) / 1e5, Math.round((lat2 / RAD) * 1e5) / 1e5];
}

/** Le cercle d'une zone, fermé, posé sur la carte. */
export function bandRing(run: QuakeRun, band: QuakeBand, steps = 72): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i < steps; i++) ring.push(destination(run.epicentre, (i / steps) * 360, band.radiusKm));
  ring.push(ring[0]);
  return ring;
}

/** Un lieu que le séisme secoue : à quelle distance, avec quelle intensité. */
export interface QuakePlace {
  kind: "province" | "hospital" | "unit" | "shelter";
  id: string;
  name: string;
  region?: string;
  km: number;
  intensity: number;
  degree: number;
}

/** Un lieu de la station, avant qu'on le mesure. */
export interface QuakeSite {
  kind: QuakePlace["kind"];
  id: string;
  name: string;
  region?: string;
  ll: [number, number];
}

/**
 * Ce que le séisme secoue parmi ces lieux : ceux où on le ressent (degré IV et
 * plus), du plus secoué au moins secoué. Au-delà de la distance où l'équation a
 * été ajustée, un lieu n'est pas compté.
 */
export function shaken(run: QuakeRun, sites: readonly QuakeSite[]): QuakePlace[] {
  const out: QuakePlace[] = [];
  for (const s of sites) {
    const km = kmBetween(run.epicentre, s.ll);
    if (km > FITTED_KM) continue;
    const raw = rawIntensity(run.setup.magnitude, run.setup.depthKm, km);
    if (raw < degreeFloor(FIRST_DEGREE)) continue;
    out.push({ kind: s.kind, id: s.id, name: s.name, ...(s.region ? { region: s.region } : {}), km: Math.round(km), intensity: intensityAt(run.setup.magnitude, run.setup.depthKm, km), degree: degreeOf(raw) });
  }
  return out.sort((a, b) => b.intensity - a.intensity || a.km - b.km || a.name.localeCompare(b.name, "fr"));
}

/** La fiche garde au plus autant de provinces, de communes et d'hôpitaux : les plus secoués (80 lieux en tout). */
const PROVINCES_MAX = 30;
const COMMUNES_MAX = 25;
const HOSPITALS_MAX = 25;

/** Une somme d'habitants est une estimation : la fiche en garde trois chiffres significatifs, pas l'unité près. */
export const estimate = (people: number): number => (people > 0 ? Number(people.toPrecision(3)) : 0);

/** La réplique la plus forte qu'on attend, et jusqu'où elle secouerait encore au degré des dégâts. */
export interface Aftershock {
  magnitude: number;
  /** Son intensité à l'épicentre ; `null` quand sa magnitude est sous ce que l'équation sait lire. */
  peak: number | null;
  /** Jusqu'où elle atteint le degré VI (km) ; 0 : nulle part. */
  damageKm: number;
}

/** La plus forte réplique attendue de ce séisme, au même foyer (loi de Båth). */
export function aftershockOf(run: QuakeRun): Aftershock {
  const magnitude = largestAftershock(run.setup.magnitude);
  if (magnitude < QUAKE_BOUNDS.magnitude[0]) return { magnitude, peak: null, damageKm: 0 };
  return { magnitude, peak: intensityAt(magnitude, run.setup.depthKm, 0), damageKm: reachKm(magnitude, run.setup.depthKm, degreeFloor(DAMAGE_DEGREE)) };
}

const ZONE_KEY = (degree: number) => `intensity_${degree}`;

/** Ce que le registre garde d'un séisme joué ; avec l'exposition, les habitants degré par degré et les communes les plus secouées. */
export function resultOf(run: QuakeRun, sites: readonly QuakeSite[], exposure: Exposure | null = null): ScenarioResultBody {
  const places = shaken(run, sites);
  const provinces = places.filter((p) => p.kind === "province");
  const hospitals = places.filter((p) => p.kind === "hospital" && p.degree >= DAMAGE_DEGREE);
  const radius = (degree: number) => bandOf(run, degree)?.radiusKm ?? 0;
  const figures: ScenarioResultBody["figures"] = [{ key: "intensity_max", value: run.peak, unit: "ems" }];
  for (const [key, degree] of [["radius_vi", 6], ["radius_vii", 7], ["radius_viii", 8]] as const) {
    if (radius(degree) > 0) figures.push({ key, value: Math.round(radius(degree)), unit: "km" });
  }
  figures.push(
    { key: "provinces_felt", value: provinces.length, unit: "provinces" },
    { key: "provinces_damage", value: provinces.filter((p) => p.degree >= DAMAGE_DEGREE).length, unit: "provinces" },
  );
  // Les habitants « au degré et au-dessus » : la médiane, puis la secousse forte là où elle change la décision.
  // Ceux de la zone des dégâts (degré VI et plus) sont la population exposée de la fiche : ils ne se redisent pas ici.
  const row = (degree: number) => exposure?.rows.find((r) => r.degree === degree);
  for (const [key, degree] of [["pop_vii", 7], ["pop_viii", 8]] as const) {
    const people = row(degree)?.people ?? 0;
    if (people > 0) figures.push({ key, value: estimate(people), unit: "people" });
  }
  for (const [key, degree] of [["pop_vi_high", 6], ["pop_vii_high", 7], ["pop_viii_high", 8]] as const) {
    const strong = row(degree)?.strong ?? 0;
    if (strong > 0) figures.push({ key, value: estimate(strong), unit: "people" });
  }
  figures.push({ key: "aftershock", value: largestAftershock(run.setup.magnitude), unit: "" });
  // Les communes de la zone des dégâts, les plus secouées puis les plus peuplées.
  const communes = (exposure?.communes ?? []).filter((c) => c.degree >= DAMAGE_DEGREE).slice(0, COMMUNES_MAX);
  // Les hôpitaux de la zone des dégâts sont enregistrés un par un, pas comptés : le registre ne montre à chaque
  // compte que ceux qu'il voit (ADR 0041), et un total gardé dans la fiche contredirait la liste d'un compte civil.
  return {
    model: "allen-2012",
    figures,
    reached: [
      ...provinces.slice(0, PROVINCES_MAX).map((p) => ({ kind: "province" as const, id: p.id, name: p.name, minutes: null, value: p.intensity, unit: "ems" as const })),
      ...communes.map((c) => ({ kind: "city" as const, id: c.id, name: c.name, minutes: null, value: c.intensity, unit: "ems" as const })),
      ...hospitals.slice(0, HOSPITALS_MAX).map((p) => ({ kind: "hospital" as const, id: p.id, name: p.name, minutes: null, value: p.intensity, unit: "ems" as const })),
    ],
    // Du degré V au plus fort : la zone où l'on a peur, puis celles où le bâti souffre.
    zones: run.bands.filter((b) => b.degree >= 5 && !b.beyond).map((b) => ({ key: ZONE_KEY(b.degree), ring: bandRing(run, b, 64) })),
    // La population de la zone des dégâts, d'après la médiane.
    exposed: exposure ? estimate(row(DAMAGE_DEGREE)?.people ?? 0) : null,
  };
}

/** Des réglages posés à la main : dans les bornes du registre, au dixième pour la magnitude, au kilomètre pour le foyer. */
export function tidy(setup: QuakeSetup): QuakeSetup {
  const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
  return {
    magnitude: Math.round(within(setup.magnitude, QUAKE_BOUNDS.magnitude) * 10) / 10,
    depthKm: Math.round(within(setup.depthKm, QUAKE_BOUNDS.depthKm)),
    night: setup.night === true,
  };
}

/**
 * Le séisme qu'une adresse demande de rejouer (`?ll=lng,lat&m=6.8&h=19`, posée
 * par la fiche d'un séisme suivi) : son épicentre et ses réglages, ou `null`
 * si elle ne décrit pas un séisme que l'équation sait lire. Une magnitude hors
 * des bornes n'est pas ramenée dedans : ce ne serait plus le même séisme. Un
 * foyer plus haut que le plancher y est compté, comme dans la veille.
 */
export function observedQuake(ll: string | null, m: string | null, h: string | null): { epicentre: [number, number]; setup: QuakeSetup } | null {
  const [lng, lat] = (ll ?? "").split(",").map(Number);
  const magnitude = Number(m);
  const depthKm = Number(h);
  if (![lng, lat, magnitude, depthKm].every(Number.isFinite) || m === null || h === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || depthKm < 0) return null;
  if (magnitude < QUAKE_BOUNDS.magnitude[0] || magnitude > QUAKE_BOUNDS.magnitude[1]) return null;
  return { epicentre: [lng, lat], setup: tidy({ magnitude, depthKm, night: false }) };
}

/** Un séisme de cette magnitude se rejoue-t-il dans le simulateur ? */
export const replayable = (magnitude: number): boolean => magnitude >= QUAKE_BOUNDS.magnitude[0] && magnitude <= QUAKE_BOUNDS.magnitude[1];

/**
 * Les réglages que porte l'hypothèse d'un scénario ; ce qu'elle ne dit pas
 * garde la valeur courante. Ses nombres sont repris tels quels : le calcul joue
 * la fiche, pas un arrondi de la fiche.
 */
export function setupOf(params: ScenarioParams, current: QuakeSetup): QuakeSetup {
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  return { magnitude: num(params.magnitude, current.magnitude), depthKm: num(params.depthKm, current.depthKm), night: params.night === true };
}

/** L'hypothèse d'un scénario que décrivent ces réglages. */
export function paramsOf(setup: QuakeSetup): ScenarioParams {
  return { magnitude: setup.magnitude, depthKm: setup.depthKm, ...(setup.night ? { night: true } : {}) };
}

/** Cette fiche porte-t-elle l'hypothèse et l'épicentre que ce calcul a joués ? Sinon, son résultat ne lui appartient pas. */
export function playedFor(run: QuakeRun, sheet: { params: ScenarioParams; place: { ll: readonly number[] } }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  return JSON.stringify(setupOf(sheet.params, run.setup)) === JSON.stringify(run.setup) && near(sheet.place.ll[0], run.epicentre[0]) && near(sheet.place.ll[1], run.epicentre[1]);
}
