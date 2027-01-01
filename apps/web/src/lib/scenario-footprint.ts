// L'emprise d'un résultat enregistré : ce que la fiche d'un scénario dessine
// sur sa carte (ADR 0111). Les contours sont ceux que le simulateur a laissés
// au registre ; ici on ne calcule rien, on les range pour les montrer.

import { NRBC_LEVEL_COLOR, SEED_COLOR } from "@/lib/map/palette";
import { degreeColor } from "@/lib/quake/palette";
import type { ScenarioZone } from "@/lib/scenarios";

/** Un contour dont on ne connaît pas la clé : une teinte neutre plutôt qu'une couleur qui voudrait dire quelque chose. */
const UNKNOWN_COLOR = "#64748B";

/** La couleur d'un contour : celle que son simulateur lui donne sur la carte. */
export function zoneColor(key: string): string {
  if (key === "danger" || key === "protection" || key === "vigilance") return NRBC_LEVEL_COLOR[key];
  if (key === "flooded") return SEED_COLOR.flood;
  if (key === "burnt") return SEED_COLOR.fire;
  const degree = /^intensity_(\d{1,2})$/.exec(key);
  return degree ? degreeColor(Number(degree[1])) : UNKNOWN_COLOR;
}

type Box = [[number, number], [number, number]];

const boxOf = (ring: readonly (readonly [number, number])[]): Box => {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < w) w = lng;
    if (lng > e) e = lng;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return [
    [w, s],
    [e, n],
  ];
};

const spanOf = ([[w, s], [e, n]]: Box): number => (e - w) * (n - s);

const finite = (ll: readonly [number, number]): boolean => Number.isFinite(ll[0]) && Number.isFinite(ll[1]);

export interface Footprint {
  /** Le cadre qui contient tous les contours et le lieu du scénario : [[ouest, sud], [est, nord]]. */
  bounds: Box;
  /** Les contours, du plus étendu au plus serré : le plus petit se dessine par-dessus. */
  zones: { key: string; color: string; ring: [number, number][]; km2?: number }[];
}

/**
 * Ce que la fiche peut dessiner d'un résultat. `null` quand il n'a laissé
 * aucun contour (le tsunami donne des hauteurs par ville, pas une surface).
 * Un anneau de moins de trois sommets, ou qui porte une coordonnée illisible,
 * n'est pas un contour : il est écarté sans faire tomber les autres.
 */
export function footprintOf(zones: readonly ScenarioZone[], place: readonly [number, number]): Footprint | null {
  const drawn = zones
    .filter((z) => z.ring.length >= 4 && z.ring.every(finite))
    .map((z) => ({ key: z.key, color: zoneColor(z.key), ring: z.ring.map(([lng, lat]) => [lng, lat] as [number, number]), km2: z.km2, box: boxOf(z.ring) }))
    .sort((a, b) => spanOf(b.box) - spanOf(a.box));
  if (drawn.length === 0) return null;
  let [[w, s], [e, n]] = drawn[0].box;
  for (const z of drawn) {
    w = Math.min(w, z.box[0][0]);
    s = Math.min(s, z.box[0][1]);
    e = Math.max(e, z.box[1][0]);
    n = Math.max(n, z.box[1][1]);
  }
  if (finite(place)) {
    w = Math.min(w, place[0]);
    e = Math.max(e, place[0]);
    s = Math.min(s, place[1]);
    n = Math.max(n, place[1]);
  }
  return {
    bounds: [
      [w, s],
      [e, n],
    ],
    zones: drawn.map(({ key, color, ring, km2 }) => ({ key, color, ring, ...(km2 === undefined ? {} : { km2 }) })),
  };
}

/** Les contours en GeoJSON, dans l'ordre où ils se dessinent. */
export function footprintFeatures(fp: Footprint): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: fp.zones.map((z) => ({ type: "Feature", properties: { key: z.key, color: z.color }, geometry: { type: "Polygon", coordinates: [z.ring] } })),
  };
}
