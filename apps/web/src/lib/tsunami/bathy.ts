// ============================================================================
// IRIS — la bathymétrie que le simulateur de tsunami lit
//
// Une grille de profondeurs de Dakhla au golfe de Cadix et à la mer
// d'Alboran, embarquée avec l'application (`public/data/bathymetrie-z6.bin.gz`,
// fabriquée par `scripts/bathymetrie.mjs` depuis ETOPO1, NOAA, domaine
// public). Elle suit le découpage des tuiles de la carte : une cellule est un
// pixel d'une tuile de zoom 6, soit environ deux kilomètres à nos latitudes.
// Le simulateur ne demande donc rien à un tiers pour calculer (ADR 0006).
// ============================================================================

import { TILE, tileFracToLngLat, type DemGrid } from "@/lib/flood/grid";

export const EARTH_RADIUS = 6_371_000;
export const GRAVITY = 9.81;

/**
 * En dessous de cette profondeur (m), une cellule est tenue pour la côte. Un
 * calcul à deux kilomètres de maille ne résout pas les petits fonds ; c'est la
 * loi de Green qui mène la vague du large au rivage (`coast.ts`).
 */
export const MIN_DEPTH = 10;

export interface BathyGrid {
  z: number;
  /** Tuile du coin nord-ouest, nombre de tuiles. */
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  width: number;
  height: number;
  /** Profondeur (m) par cellule, ligne par ligne du nord au sud ; 0 = terre ou petit fond. */
  depth: Float32Array;
}

const MAGIC = 0x4942;

/** Lit la grille depuis le fichier décompressé. */
export function decodeBathymetry(buffer: ArrayBuffer): BathyGrid {
  const head = new Uint16Array(buffer, 0, 8);
  if (head[0] !== MAGIC || head[1] !== 1) throw new Error("bathymétrie illisible");
  const [, , z, x0, y0, tx, ty, tile] = head;
  const width = tx * tile;
  const height = ty * tile;
  const deltas = new Uint16Array(buffer, 16, width * height);
  const depth = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    let v = 0;
    for (let x = 0; x < width; x++) {
      v = (v + deltas[y * width + x]) & 0xffff;
      depth[y * width + x] = v >= MIN_DEPTH ? v : 0;
    }
  }
  return { z, x0, y0, tx, ty, width, height, depth };
}

let pending: Promise<BathyGrid> | null = null;

/** Charge la grille une fois par session ; elle est servie par la station elle-même. */
export function loadBathymetry(): Promise<BathyGrid> {
  pending ??= (async () => {
    const res = await fetch("/data/bathymetrie-z6.bin.gz");
    if (!res.ok || !res.body) throw new Error("bathymétrie absente");
    const bytes = new Uint8Array(await res.arrayBuffer());
    // Le fichier arrive compressé, sauf si le serveur l'a déjà ouvert en route.
    const zipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const raw = zipped ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : bytes.buffer;
    return decodeBathymetry(raw);
  })().catch((e) => {
    pending = null;
    throw e;
  });
  return pending;
}

/** Longitude et latitude du centre d'une cellule. */
export function cellLngLat(g: BathyGrid, px: number, py: number): [number, number] {
  return tileFracToLngLat(g.x0 + (px + 0.5) / TILE, g.y0 + (py + 0.5) / TILE, g.z);
}

/** Le pas en longitude d'une cellule (rad) : le même partout sur la grille. */
export const cellAngle = (g: BathyGrid): number => (2 * Math.PI) / (2 ** g.z * TILE);

/** Latitude (rad) du centre de chaque ligne, puis de la limite sous chaque ligne. */
export function rowLatitudes(g: BathyGrid): { centre: Float64Array; south: Float64Array } {
  const centre = new Float64Array(g.height);
  const south = new Float64Array(g.height);
  const rad = Math.PI / 180;
  for (let j = 0; j < g.height; j++) {
    centre[j] = tileFracToLngLat(0, g.y0 + (j + 0.5) / TILE, g.z)[1] * rad;
    south[j] = tileFracToLngLat(0, g.y0 + (j + 1) / TILE, g.z)[1] * rad;
  }
  return { centre, south };
}

/**
 * La grille d'affichage : la même emprise, une cellule pour `factor` × `factor`
 * cellules de calcul. Elle a la forme d'une grille de relief, pour que la carte
 * la pose entre ses quatre coins comme une crue ou un feu.
 */
export function displayGrid(g: BathyGrid, factor: number): DemGrid {
  const shift = Math.log2(factor);
  if (!Number.isInteger(shift) || g.x0 % factor !== 0 || g.y0 % factor !== 0 || g.tx % factor !== 0 || g.ty % factor !== 0) throw new Error("réduction impossible sur cette grille");
  return { z: g.z - shift, x0: g.x0 / factor, y0: g.y0 / factor, tx: g.tx / factor, ty: g.ty / factor, width: g.width / factor, height: g.height / factor, elev: new Float32Array(0) };
}
