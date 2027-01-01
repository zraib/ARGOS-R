// ============================================================================
// IRIS — les images d'une simulation d'inondation : instantanés et peinture
//
// Une simulation qui court sur des heures se garde par INSTANTANÉS espacés
// régulièrement, sur la seule boîte des cellules que l'eau a touchées. Chaque
// cellule y porte la plus forte classe de danger qu'elle a connue jusque-là,
// et si l'eau y est encore : de quoi rejouer, revenir en arrière, et lire d'un
// coup d'œil où l'eau est, où elle est passée, et ce qu'elle y a menacé. Pur :
// la couche de la carte n'y ajoute que le canevas.
// ============================================================================

import { HAZARD_RGB, UNSAFE_FROM } from "@/lib/flood/hazard";
import { FLOODED_DEPTH, type FloodSimulation } from "@/lib/flood/hydro";
import type { SpreadFrame, SpreadPalette } from "@/lib/sim/spread";

export { frameBox, unionBox } from "@/lib/sim/spread";

/** Dans la valeur d'une cellule : les trois bits bas portent la classe (1 à 6), celui-ci dit que l'eau s'est retirée. */
export const PASSED = 8;

/** Un instantané de crue : `data` porte, par cellule, la classe de danger atteinte jusque-là (0 : jamais inondée), plus `PASSED` si l'eau n'y est plus. */
export interface FloodFrame extends SpreadFrame {
  /** Surface inondée à un moment ou à un autre jusque-là, et sa part dangereuse à pied (km²). `area` est la surface sous l'eau à cet instant. */
  everKm2: number;
  unsafeKm2: number;
  /** Plus haute lame atteinte où que ce soit jusque-là (m) ; volume au sol, entré, parti en mer et sorti par les bords du relief (m³). */
  maxDepth: number;
  volume: number;
  volumeIn: number;
  volumeSea: number;
  volumeEdge: number;
}

/** L'instantané de l'état courant, daté `t` (l'instant programmé, pas celui du dernier pas). */
export function snapshotFrame(sim: FloodSimulation, t: number): FloodFrame {
  const box = sim.ever;
  const base = { t, volume: sim.volumeOnGround(), volumeIn: sim.volumeIn, volumeSea: sim.volumeSea, volumeEdge: sim.volumeEdge };
  if (!box) return { ...base, x0: 0, y0: 0, w: 0, h: 0, data: new Uint8Array(0), area: 0, everKm2: 0, unsafeKm2: 0, maxDepth: 0 };
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const data = new Uint8Array(w * h);
  let wet = 0;
  let ever = 0;
  let unsafe = 0;
  let maxDepth = 0;
  for (let y = 0; y < h; y++) {
    const row = (box.y0 + y) * sim.width + box.x0;
    for (let x = 0; x < w; x++) {
      const cls = sim.hazard[row + x];
      if (cls === 0) continue;
      ever++;
      if (cls >= UNSAFE_FROM) unsafe++;
      if (sim.peak[row + x] > maxDepth) maxDepth = sim.peak[row + x];
      if (sim.h[row + x] >= FLOODED_DEPTH) {
        wet++;
        data[y * w + x] = cls;
      } else data[y * w + x] = cls | PASSED;
    }
  }
  const km2 = (sim.dx * sim.dx) / 1e6;
  return { ...base, x0: box.x0, y0: box.y0, w, h, data, area: wet * km2, everKm2: ever * km2, unsafeKm2: unsafe * km2, maxDepth };
}

/**
 * La couleur d'une cellule : la teinte de la plus forte classe de danger
 * qu'elle a connue, pleine là où l'eau est encore, en transparence là où elle
 * s'est retirée.
 */
export const floodPalette: SpreadPalette = (v, out, o) => {
  const cls = v & 7;
  if (cls < 1 || cls > HAZARD_RGB.length) {
    out[o + 3] = 0;
    return;
  }
  const rgb = HAZARD_RGB[cls - 1];
  out[o] = rgb[0];
  out[o + 1] = rgb[1];
  out[o + 2] = rgb[2];
  out[o + 3] = v & PASSED ? 105 : 215;
};
