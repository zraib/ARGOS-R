// ============================================================================
// IRIS — les noms de lieux du référentiel, quand le fond de carte n'en a pas
//
// La carte d'une fenêtre de création lit ses noms de villes, de villages et
// de routes dans le fond vectoriel (`lib/map/plan.ts`). Sans lui — station
// hors ligne, mode souverain sans serveur de tuiles — la carte resterait
// muette : on y écrit alors les provinces et les communes du référentiel de
// la station (ADR 0035), qui sont là quoi qu'il arrive.
//
// Pas plus de noms qu'on n'en lit : un nom par case de la grille de l'écran,
// les grandes villes d'abord (le référentiel les range en tête).
// ============================================================================

import { provinceLL } from "@/lib/geo";
import type { City, Province } from "@/lib/types";

export interface PlaceLabel {
  key: string;
  name: string;
  ll: [number, number];
  tier: "province" | "city";
}

/** En deçà de ce zoom, les provinces ; au-delà, les communes. */
export const CITY_LABELS_FROM_ZOOM = 7;

/**
 * Les noms à écrire pour cette vue : dans le cadre, un par case de
 * `cell` pixels (projection fournie par la carte), au plus `max`.
 */
export function visiblePlaceLabels(
  provinces: readonly Province[],
  cities: readonly City[],
  view: { west: number; south: number; east: number; north: number; zoom: number },
  project: (ll: [number, number]) => { x: number; y: number },
  opts: { cell?: [number, number]; max?: number } = {},
): PlaceLabel[] {
  const [cw, ch] = opts.cell ?? [130, 34];
  const max = opts.max ?? 70;
  const source: PlaceLabel[] =
    view.zoom < CITY_LABELS_FROM_ZOOM
      ? provinces.map((p) => ({ key: `p:${p.v}`, name: p.v, ll: provinceLL(p), tier: "province" as const }))
      : cities.map((c) => ({ key: `c:${c.v}`, name: c.v.replace(/\s*\([^)]*\)\s*$/, ""), ll: c.ll, tier: "city" as const }));
  const taken = new Set<string>();
  const out: PlaceLabel[] = [];
  for (const place of source) {
    const [lng, lat] = place.ll;
    if (lng < view.west || lng > view.east || lat < view.south || lat > view.north) continue;
    const { x, y } = project(place.ll);
    const cell = `${Math.floor(x / cw)}:${Math.floor(y / ch)}`;
    if (taken.has(cell)) continue;
    taken.add(cell);
    out.push(place);
    if (out.length >= max) break;
  }
  return out;
}
