// ============================================================================
// IRIS — sur quel relief jouer une crue : le repérage, puis la maille (ADR 0103)
//
// Une crue ne prévient pas de sa course : un déversement s'étale sur deux
// kilomètres, une rupture de barrage descend une vallée sur cinquante. Sur un
// relief trop court, l'eau sort du domaine et le résultat ment sans le dire ;
// sur un relief large et fin, le calcul ne finit pas.
//
// D'où deux temps. Un REPÉRAGE, à maille large sur un relief très large, dit
// en une à deux secondes jusqu'où l'eau va pendant la durée jouée, et ce que
// le calcul a coûté. Le calcul se refait alors à la maille la plus fine dont
// le relief contient cette étendue, tient en mémoire, et reste dans le temps
// qu'on accepte d'attendre — le coût d'un calcul croît comme le cube de la
// finesse : quatre fois plus de cellules, deux fois plus de pas. Pur.
// ============================================================================

import { TILE } from "@/lib/flood/grid";
import type { PixelBox } from "@/lib/sim/spread";

/** Un rectangle de tuiles d'altitude contiguës. */
export interface TileRect {
  z: number;
  x0: number;
  y0: number;
  tx: number;
  ty: number;
}

/** Le repérage : des cellules d'environ 130 m, cinq tuiles de côté — plus de 160 km sous la latitude du Maroc. */
export const SCOUT_Z = 10;
const SCOUT_RADIUS = 2;
/** La maille la plus fine : environ 33 m. Au-delà, les tuiles n'apportent plus de relief nouveau. */
export const FINEST_Z = 12;
/** Tuiles qu'un calcul accepte de charger : 64, soit quatre millions de cellules. */
export const MAX_TILES = 64;
/** Cellules visitées, tous pas confondus, qu'un calcul accepte : une vingtaine de secondes sur un poste courant. */
export const MAX_CELL_STEPS = 300e6;
/** Marge laissée autour de l'étendue repérée, en part de sa taille, et au moins tant de cellules du repérage. */
const MARGIN_SHARE = 0.15;
const MARGIN_CELLS = 6;

/** Le relief du repérage : centré sur la tuile du point de départ. */
export function scoutRect(seedTile: { x: number; y: number }): TileRect {
  const side = 2 * SCOUT_RADIUS + 1;
  return { z: SCOUT_Z, x0: Math.floor(seedTile.x) - SCOUT_RADIUS, y0: Math.floor(seedTile.y) - SCOUT_RADIUS, tx: side, ty: side };
}

/** Ce que le repérage a vu. */
export interface ScoutReading {
  rect: TileRect;
  /** La boîte des cellules inondées (bornes hautes exclusives), ou `null` : à cette maille, l'eau n'a rien noyé. */
  box: PixelBox | null;
  /** La cellule du point de départ. */
  seed: { px: number; py: number };
  /** Cellules visitées, tous pas confondus. */
  cellSteps: number;
  /** Trop d'eau est sortie par les bords de ce relief pourtant large. */
  truncated: boolean;
}

/** Le rectangle de tuiles, au zoom `z`, qui couvre cette boîte de cellules du repérage. */
function rectAt(scout: TileRect, box: PixelBox, z: number): TileRect {
  const k = 2 ** (z - scout.z);
  const x0 = Math.floor((scout.x0 + box.x0 / TILE) * k);
  const y0 = Math.floor((scout.y0 + box.y0 / TILE) * k);
  const x1 = Math.ceil((scout.x0 + box.x1 / TILE) * k);
  const y1 = Math.ceil((scout.y0 + box.y1 / TILE) * k);
  return { z, x0, y0, tx: Math.max(1, x1 - x0), ty: Math.max(1, y1 - y0) };
}

/**
 * Le relief du calcul, d'après le repérage : la maille la plus fine dont le
 * rectangle de tuiles contient l'étendue repérée et sa marge, sans dépasser ni
 * le nombre de tuiles ni le coût acceptés. Quand rien de plus fin ne convient —
 * ou que l'eau sortait déjà du repérage —, c'est le relief du repérage.
 */
export function finalRect(scout: ScoutReading): TileRect {
  if (scout.truncated) return scout.rect;
  const width = scout.rect.tx * TILE;
  const height = scout.rect.ty * TILE;
  // L'étendue à contenir : ce que l'eau a noyé et le point de départ, plus la marge.
  const seen = scout.box ?? { x0: scout.seed.px, y0: scout.seed.py, x1: scout.seed.px + 1, y1: scout.seed.py + 1 };
  const mx = Math.max(MARGIN_CELLS, Math.round((seen.x1 - seen.x0) * MARGIN_SHARE));
  const my = Math.max(MARGIN_CELLS, Math.round((seen.y1 - seen.y0) * MARGIN_SHARE));
  const box: PixelBox = {
    x0: Math.max(0, Math.min(seen.x0, scout.seed.px) - mx),
    y0: Math.max(0, Math.min(seen.y0, scout.seed.py) - my),
    x1: Math.min(width, Math.max(seen.x1, scout.seed.px + 1) + mx),
    y1: Math.min(height, Math.max(seen.y1, scout.seed.py + 1) + my),
  };
  for (let z = FINEST_Z; z > scout.rect.z; z--) {
    const rect = rectAt(scout.rect, box, z);
    const cost = scout.cellSteps * 8 ** (z - scout.rect.z);
    if (rect.tx * rect.ty <= MAX_TILES && cost <= MAX_CELL_STEPS) return rect;
  }
  return scout.rect;
}
