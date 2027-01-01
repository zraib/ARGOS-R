// ============================================================================
// IRIS — ce qui s'annonce là où l'on opère (lecture pure de la vigilance)
//
// Une opération a un lieu et une nature. La vigilance dit, province par
// province et jour par jour, quels aléas approchent. Ce fichier croise les
// deux : ce qui vient chez elle, et ce qui, parmi cela, complique CETTE
// opération (le vent sur un feu, la pluie sur un glissement de terrain).
//
// Ni score ni probabilité : le niveau est celui du serveur, la mesure celle de
// la source. Une province sans donnée est « inconnue », jamais « calme ».
// ============================================================================

import { haversineKm } from "@/lib/reco";
import { ACT_LEVEL, levelAt, type HazardKind, type Level, type Peak, type WatchView } from "@/lib/anticipation/vigilance";

/** Les aléas qui compliquent une opération, selon sa nature. Le plus gênant d'abord. */
const WORSENS: Readonly<Record<string, readonly HazardKind[]>> = {
  earthquake: ["quake", "rain", "cold"],
  building_collapse: ["quake", "rain", "wind"],
  flood: ["flood", "rain"],
  landslide: ["rain", "flood", "quake"],
  storm: ["wind", "rain", "flood"],
  wildfire: ["fire", "wind", "heat"],
  coldwave: ["cold", "wind"],
  drought: ["heat", "fire"],
  tsunami: ["quake", "wind"],
  maritime: ["wind"],
  road_accident: ["rain", "wind", "cold"],
  // Le vent porte le panache, la pluie entraîne le produit.
  industrial: ["wind", "rain"],
  nrbc: ["wind", "rain"],
};

/** Un aléa annoncé chez une opération. */
export interface AheadHazard {
  hazard: HazardKind;
  level: Level;
  days: readonly (Level | null)[];
  /** Le premier jour où ce niveau est atteint, dans l'ordre des jours du tableau. */
  from: number;
  /** La mesure, quand c'est cette province qui fait le niveau de la région. */
  peak: Peak | null;
  /** Cet aléa complique la nature même de l'opération. */
  worsens: boolean;
}

export interface Ahead {
  province: string;
  region: string;
  /** Jour par jour, le plus haut niveau ; `null` : sans donnée. */
  days: readonly (Level | null)[];
  /** Le plus haut niveau de la période ; `null` : la province n'a aucune donnée. */
  level: Level | null;
  /** Au-dessus du vert seulement : ce qui complique l'opération d'abord, puis le plus grave. */
  hazards: AheadHazard[];
}

export interface OperationLike {
  id: string;
  type: string;
  ll: [number, number];
}

/** Ce qui s'annonce au lieu d'une opération ; `null` sans province connue. */
export function aheadOf(op: Pick<OperationLike, "type" | "ll">, view: WatchView): Ahead | null {
  const province = view.provinces.reduce<WatchView["provinces"][number] | null>(
    (best, p) => (!best || haversineKm(op.ll, p.ll as [number, number]) < haversineKm(op.ll, best.ll as [number, number]) ? p : best),
    null,
  );
  if (!province) return null;
  const region = view.regions.find((r) => r.region === province.region);
  const worsens = WORSENS[op.type] ?? [];
  const hazards = province.alerts
    .map((a): AheadHazard => {
      const days = a.days as (Level | null)[];
      const level = levelAt(days, null) ?? 1;
      const peak = region?.hazards.find((h) => h.hazard === a.hazard)?.peak ?? null;
      return { hazard: a.hazard, level, days, from: days.indexOf(level), peak: peak?.province === province.province ? peak : null, worsens: worsens.includes(a.hazard) };
    })
    .filter((h) => h.level >= 2)
    .sort((a, b) => Number(b.worsens) - Number(a.worsens) || b.level - a.level || a.from - b.from);
  return { province: province.province, region: province.region, days: province.days as (Level | null)[], level: levelAt(province.days as (Level | null)[], null), hazards };
}

export interface OperationAhead<T extends OperationLike> {
  op: T;
  ahead: Ahead;
}

/** Les opérations et ce qui s'y annonce, de la plus menacée à la moins menacée. */
export function operationsAhead<T extends OperationLike>(ops: readonly T[], view: WatchView): OperationAhead<T>[] {
  const first = (a: Ahead) => a.hazards.find((h) => h.level === a.level)?.from ?? 99;
  return ops
    .map((op) => ({ op, ahead: aheadOf(op, view) }))
    .filter((x): x is OperationAhead<T> => x.ahead !== null)
    .sort((a, b) => (b.ahead.level ?? 0) - (a.ahead.level ?? 0) || Number(b.ahead.hazards[0]?.worsens ?? false) - Number(a.ahead.hazards[0]?.worsens ?? false) || first(a.ahead) - first(b.ahead) || a.op.id.localeCompare(b.op.id));
}

/** Une opération est menacée quand un aléa orange ou rouge y est annoncé. */
export const threatened = <T extends OperationLike>(list: readonly OperationAhead<T>[]): OperationAhead<T>[] => list.filter((x) => (x.ahead.level ?? 0) >= ACT_LEVEL);

/** L'aléa le plus grave d'une opération, celui qu'une ligne montre. */
export const worstOf = (a: Ahead): AheadHazard | null => [...a.hazards].sort((x, y) => y.level - x.level || Number(y.worsens) - Number(x.worsens) || x.from - y.from)[0] ?? null;

/** L'aléa le plus grave d'un jour donné. */
export const worstOn = (a: Ahead, day: number): { hazard: HazardKind; level: Level } | null =>
  a.hazards
    .map((h) => ({ hazard: h.hazard, level: h.days[day] ?? null }))
    .filter((x): x is { hazard: HazardKind; level: Level } => x.level !== null && x.level >= 2)
    .sort((x, y) => y.level - x.level)[0] ?? null;
