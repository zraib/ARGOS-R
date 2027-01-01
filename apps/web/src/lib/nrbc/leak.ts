// ============================================================================
// IRIS — un rejet supposé, tel qu'on le lit et tel qu'on l'enregistre (ADR 0105)
//
// Un panache se trace pour un incident en cours, avec le vent de la prévision,
// ou pour une HYPOTHÈSE : un point, une substance, une ampleur, un vent qu'on
// donne. Le serveur trace les deux avec les mêmes gabarits (ATP-45, ERG 2024) ;
// ce fichier dit ce qu'est l'hypothèse, ce qu'on lit des zones rendues, et ce
// que le registre des scénarios (ADR 0100) en garde : les distances du
// référentiel retenu, ses zones, et les lieux de la station qu'elles contiennent.
//
// Ni concentration ni victimes : un gabarit est un périmètre de précaution, pas
// une dispersion. Le bilan d'un scénario se pose, il ne se calcule pas.
// Pur.
// ============================================================================

import type { ScenarioResultBody } from "@/lib/api-client";
import type { ScenarioParams } from "@/lib/scenarios";
import type { SpreadPoi } from "@/lib/sim/spread";
import type { NrbcPlume, NrbcPlumeZoneProps } from "@/lib/types";

export type PlumeModel = "atp45" | "erg";
export type PlumeLevel = NrbcPlumeZoneProps["level"];

/** L'hypothèse d'un rejet. Sans fiche de substance, seul le gabarit ATP-45 se trace. */
export interface LeakSetup {
  spill: "small" | "large";
  /** Vitesse du vent à 10 m, km/h. */
  windKmh: number;
  /** Direction d'où vient le vent, degrés depuis le nord. */
  windFromDeg: number;
  /** De nuit : l'air est stable, la table de l'ERG porte plus loin. */
  night: boolean;
  substanceId: string | null;
  /** Le nom tel qu'on l'a lu en posant l'hypothèse : la fiche le garde pour qui n'a pas le catalogue. */
  substanceName: string;
}

/** Le départ du simulateur : le grand déversement, l'hypothèse prudente, sous un vent établi. */
export const LEAK_DEFAULTS: LeakSetup = { spill: "large", windKmh: 15, windFromDeg: 0, night: false, substanceId: null, substanceName: "" };

/** Les bornes du vent : celles du registre et du serveur. */
export const LEAK_BOUNDS = { windKmh: [0, 200], windFromDeg: [0, 359] } as const;

/** Sous ce vent, l'ATP-45 ne désigne pas de secteur : le nuage peut dériver de tous côtés. */
export const LOW_WIND_KMH = 10;

/** Un panache rendu par le serveur pour une hypothèse : ce qui a été joué, et ce qui en est revenu. */
export interface LeakRun {
  point: [number, number];
  setup: LeakSetup;
  view: NrbcPlume;
}

/** Des réglages posés à la main : dans les bornes, au kilomètre-heure et au degré. */
export function tidy(setup: LeakSetup): LeakSetup {
  const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  const deg = Math.round(Number.isFinite(setup.windFromDeg) ? setup.windFromDeg : 0);
  return {
    spill: setup.spill === "small" ? "small" : "large",
    windKmh: Math.round(within(setup.windKmh, LEAK_BOUNDS.windKmh)),
    // 360 et 0 disent le même nord ; un cap se lit de 0 à 359.
    windFromDeg: ((deg % 360) + 360) % 360,
    night: setup.night === true,
    substanceId: setup.substanceId || null,
    substanceName: (setup.substanceName ?? "").trim().slice(0, 80),
  };
}

/** Ce que la question posée au serveur demande, dans les mots de sa route. */
export function queryOf(point: [number, number], setup: LeakSetup, models?: PlumeModel): { ll: string; windKmh: string; windFromDeg: string; spill: "small" | "large"; night?: string; substanceId?: string; models?: string } {
  return {
    ll: `${point[0]},${point[1]}`,
    windKmh: String(setup.windKmh),
    windFromDeg: String(setup.windFromDeg),
    spill: setup.spill,
    ...(setup.night ? { night: "true" } : {}),
    ...(setup.substanceId ? { substanceId: setup.substanceId } : {}),
    ...(models ? { models } : {}),
  };
}

/** Une zone du panache : ce qu'elle est, et son contour. */
export interface LeakZone extends NrbcPlumeZoneProps {
  ring: [number, number][];
}

/** Les zones d'un référentiel, telles que le serveur les a rendues. */
export function zonesOf(view: NrbcPlume, model: PlumeModel): LeakZone[] {
  return view.fc.features.filter((f) => f.properties.model === model).map((f) => ({ ...f.properties, ring: f.geometry.coordinates[0] as [number, number][] }));
}

/** L'ERG a-t-il des distances pour cette hypothèse ? Sans substance, ou sans sa ligne de la table, non. */
export const hasErg = (view: NrbcPlume): boolean => view.fc.features.some((f) => f.properties.model === "erg");

/**
 * Le référentiel retenu : celui qu'on demande s'il a rendu des zones, sinon
 * l'ERG quand la substance a ses distances (il parle d'elle, l'ATP-45 de toute
 * substance), sinon l'ATP-45.
 */
export function leadOf(view: NrbcPlume, wanted: PlumeModel | null): PlumeModel {
  if (wanted === "atp45" && zonesOf(view, "atp45").length > 0) return "atp45";
  return hasErg(view) ? "erg" : "atp45";
}

/** Ce qui se pose sur le terrain : un périmètre. La nappe d'axe tracée sous le seuil de vent n'en est pas un. */
export function perimeters(view: NrbcPlume, model: PlumeModel): LeakZone[] {
  return zonesOf(view, model).filter((z) => !z.lowWind);
}

/** La zone d'un niveau, pour le référentiel retenu. */
export function zoneAt(view: NrbcPlume, model: PlumeModel, level: PlumeLevel): LeakZone | null {
  return perimeters(view, model).find((z) => z.level === level) ?? null;
}

/** Un point est-il dans un contour fermé ? Lancer de rayon, en degrés : aux portées d'un panache, la Terre est plate. */
export function inRing(ll: readonly [number, number], ring: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > ll[1] !== yj > ll[1] && ll[0] < ((xj - xi) * (ll[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance entre deux points, en km (haversine, rayon moyen). */
export function kmBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const SEVERITY: Record<PlumeLevel, number> = { danger: 0, protection: 1, vigilance: 2 };

/** Un lieu de la station pris dans une zone : laquelle, à quelle distance du rejet, et quand le vent y porte le nuage. */
export interface LeakPlace {
  id: string;
  kind: SpreadPoi["kind"];
  name: string;
  level: PlumeLevel;
  km: number;
  /**
   * Minutes que met le vent de l'hypothèse à parcourir cette distance. 0 dans
   * la zone d'isolement, qu'on tient pour atteinte d'emblée ; `null` dans une
   * zone de vigilance, où le vent est trop faible pour dire une direction.
   */
  minutes: number | null;
}

/**
 * Les lieux que contiennent les périmètres du référentiel retenu, du plus
 * exposé au moins exposé, puis du plus proche au plus lointain. Un lieu pris
 * dans deux zones compte dans la plus sévère.
 */
export function reached(run: LeakRun, model: PlumeModel, places: readonly SpreadPoi[]): LeakPlace[] {
  const zones = [...perimeters(run.view, model)].sort((a, b) => SEVERITY[a.level] - SEVERITY[b.level]);
  const out: LeakPlace[] = [];
  for (const p of places) {
    const zone = zones.find((z) => inRing(p.ll, z.ring));
    if (!zone) continue;
    const km = kmBetween(run.point, p.ll);
    const minutes = zone.level === "danger" ? 0 : zone.level === "vigilance" || run.setup.windKmh < 1 ? null : Math.round((km / run.setup.windKmh) * 60);
    out.push({ id: p.id, kind: p.kind, name: p.nom, level: zone.level, km: Math.round(km * 10) / 10, minutes });
  }
  return out.sort((a, b) => SEVERITY[a.level] - SEVERITY[b.level] || a.km - b.km);
}

/** Ce que le registre garde au plus des lieux atteints : une fiche reste lisible. */
const PLACES_MAX = 60;

/**
 * Le résultat tel que le registre l'enregistre, pour le référentiel retenu :
 * ses distances, ses périmètres, les lieux qu'ils contiennent. Les hôpitaux et
 * les unités sont enregistrés un par un, jamais comptés : le registre ne montre
 * à chaque compte que ceux qu'il voit (ADR 0041).
 */
export function resultOf(run: LeakRun, model: PlumeModel, places: readonly SpreadPoi[]): ScenarioResultBody {
  const at = (level: PlumeLevel) => zoneAt(run.view, model, level);
  const figures: ScenarioResultBody["figures"] = [];
  const danger = at("danger");
  const protection = at("protection");
  const vigilance = at("vigilance");
  if (model === "erg") {
    if (danger?.radiusKm) figures.push({ key: "isolate_m", value: Math.round(danger.radiusKm * 1000), unit: "m" });
    if (protection?.reachKm) figures.push({ key: "protect_km", value: protection.reachKm, unit: "km" });
  } else {
    if (danger?.radiusKm) figures.push({ key: "danger_km", value: danger.radiusKm, unit: "km" });
    const reach = protection?.reachKm ?? vigilance?.radiusKm;
    if (reach) figures.push({ key: "hazard_km", value: reach, unit: "km" });
    // Le secteur de l'ATP-45 s'ouvre de 30° de part et d'autre de l'axe ; sous le seuil de vent il n'y a pas de secteur.
    if (protection) figures.push({ key: "half_angle", value: 30, unit: "deg" });
  }
  return {
    model,
    figures,
    reached: reached(run, model, places)
      .slice(0, PLACES_MAX)
      .map((p) => ({ kind: p.kind, id: p.id, name: p.name, minutes: p.minutes, value: p.km, unit: "km" as const })),
    zones: perimeters(run.view, model).map((z) => ({ key: z.level, ring: z.ring })),
    exposed: null,
  };
}

/**
 * Les réglages que porte l'hypothèse d'un scénario ; ce qu'elle ne dit pas
 * prend la valeur donnée. Ses nombres sont repris tels quels : le calcul joue
 * la fiche, pas un arrondi de la fiche.
 */
export function setupOf(params: ScenarioParams, current: LeakSetup): LeakSetup {
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  return {
    spill: params.spill === "small" ? "small" : params.spill === "large" ? "large" : current.spill,
    windKmh: num(params.windKmh, current.windKmh),
    windFromDeg: num(params.windFromDeg, current.windFromDeg),
    night: params.night === true,
    substanceId: params.substanceId || null,
    substanceName: params.substanceName ?? "",
  };
}

/** L'hypothèse d'un scénario que décrivent ces réglages. */
export function paramsOf(setup: LeakSetup): ScenarioParams {
  return {
    ...(setup.substanceId ? { substanceId: setup.substanceId } : {}),
    ...(setup.substanceName ? { substanceName: setup.substanceName } : {}),
    spill: setup.spill,
    windKmh: setup.windKmh,
    windFromDeg: setup.windFromDeg,
    ...(setup.night ? { night: true } : {}),
  };
}

/** Cette fiche porte-t-elle l'hypothèse et le point que ce calcul a joués ? Sinon, son résultat ne lui appartient pas. */
export function playedFor(run: LeakRun, sheet: { params: ScenarioParams; place: { ll: readonly number[] } }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const asked = setupOf(sheet.params, LEAK_DEFAULTS);
  // Le nom est un libellé : deux fiches de la même substance, lues dans deux langues, jouent le même rejet.
  const same = (a: LeakSetup, b: LeakSetup) => JSON.stringify({ ...a, substanceName: "" }) === JSON.stringify({ ...b, substanceName: "" });
  return same(asked, run.setup) && near(sheet.place.ll[0], run.point[0]) && near(sheet.place.ll[1], run.point[1]);
}

/** Vers où va le nuage : l'opposé de la direction d'où vient le vent. */
export const downwindDeg = (windFromDeg: number): number => (windFromDeg + 180) % 360;
