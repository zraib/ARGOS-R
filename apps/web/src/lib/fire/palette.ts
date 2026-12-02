// ============================================================================
// lib/fire/palette.ts — les couleurs du feu simulé
//
// Le front qui s'allume, les flammes installées, les braises : trois teintes,
// lues par la couche de carte (qui peint le front) ET par la légende du panneau
// « Feux de forêt ». Le module ne dépend d'aucun moteur de carte : un panneau
// ou une page peut lire ces couleurs sans charger MapLibre.
// ============================================================================

import { FIRE_BURNT, FIRE_FLAME_MAX } from "@/lib/fire/run";
import type { SpreadPalette } from "@/lib/sim/spread";

/** Couleurs de la légende : le front qui vient de s'allumer, les flammes installées, les braises. */
export const FIRE_NEW_RGB: readonly [number, number, number] = [255, 214, 64];
export const FIRE_OLD_RGB: readonly [number, number, number] = [196, 32, 18];
export const FIRE_EMBER_RGB: readonly [number, number, number] = [72, 52, 44];

/** La couleur d'un état : 1..200 flammes (du jaune vif au rouge sombre selon leur âge), 255 braises. */
export const firePalette: SpreadPalette = (v, out, o) => {
  if (v >= FIRE_BURNT) {
    out[o] = FIRE_EMBER_RGB[0];
    out[o + 1] = FIRE_EMBER_RGB[1];
    out[o + 2] = FIRE_EMBER_RGB[2];
    out[o + 3] = 175;
    return;
  }
  const t = Math.min(1, (v - 1) / (FIRE_FLAME_MAX - 1));
  out[o] = Math.round(FIRE_NEW_RGB[0] + (FIRE_OLD_RGB[0] - FIRE_NEW_RGB[0]) * t);
  out[o + 1] = Math.round(FIRE_NEW_RGB[1] + (FIRE_OLD_RGB[1] - FIRE_NEW_RGB[1]) * t);
  out[o + 2] = Math.round(FIRE_NEW_RGB[2] + (FIRE_OLD_RGB[2] - FIRE_NEW_RGB[2]) * t);
  out[o + 3] = 230;
};
