// ============================================================================
// lib/fire/palette.ts — les couleurs du feu simulé
//
// Ce qui a brûlé se lit par la flamme du front à son passage : quatre classes,
// du jaune au pourpre, celles de ce que les secours peuvent encore attaquer.
// Le front lui-même porte la même teinte, pleine ; derrière lui elle est en
// transparence, pour que la carte se lise dessous. Lues par la couche de carte
// ET par la légende du panneau. Le module ne dépend d'aucun moteur de carte.
// ============================================================================

import { FIRE_FRONT } from "@/lib/fire/run";
import type { SpreadPalette } from "@/lib/sim/spread";

/** Une teinte par classe de flamme : moins de 1,2 m, 1,2 à 2,4 m, 2,4 à 3,4 m, plus de 3,4 m. */
export const FLAME_CLASS_RGB: readonly (readonly [number, number, number])[] = [
  [245, 196, 32],
  [240, 120, 24],
  [212, 40, 40],
  [116, 24, 84],
];

const BURNT_ALPHA = 150;

/** La couleur d'un état : 1 à 4 brûlé, 5 à 8 le front y est encore. */
export const firePalette: SpreadPalette = (v, out, o) => {
  const front = v > FIRE_FRONT;
  const c = FLAME_CLASS_RGB[Math.min(3, Math.max(0, Math.round(front ? v - FIRE_FRONT : v) - 1))];
  out[o] = c[0];
  out[o + 1] = c[1];
  out[o + 2] = c[2];
  out[o + 3] = front ? 255 : BURNT_ALPHA;
};
