// ============================================================================
// IRIS — du large au rivage : la hauteur à la côte et le niveau du message
//
// Le calcul au large s'arrête à dix mètres de fond : pour lui, la côte est un
// mur posé là. Ce n'est pas une faiblesse qu'on corrige en extrapolant. Le
// dernier kilomètre est court devant la longueur de l'onde (une dizaine de
// kilomètres par dix mètres de fond) : la mer y monte d'un bloc, comme contre
// un mur, et la hauteur lue au pied du mur est celle qu'on attend au rivage.
// Quand la grille ne descend pas jusqu'à dix mètres devant une côte abrupte,
// la loi de Green (H·h^¼ = constante) y mène la vague, comme le font les
// centres d'alerte entre leurs points de prévision et la côte.
//
// Le niveau du message est celui du système d'alerte de l'Atlantique nord-est
// et de la Méditerranée (NEAMTWS ; Tinti et al. 2012, NHESS 12, 843) :
// information sous 0,2 m, avis de 0,2 à 0,5 m (courants, ports, plages),
// alerte au-delà de 0,5 m (la mer entre dans les terres).
//
// Ce que cela ne dit pas : jusqu'où l'eau entre, ni ce que fait un port, une
// baie ou un estuaire. Cela dépend du relief fin de chaque rivage, que ce
// modèle ne voit pas : la hauteur réelle peut s'en écarter du simple au double.
// ============================================================================

import type { Lang } from "@/lib/types";
import { lngLatToTileFrac, TILE } from "@/lib/flood/grid";
import { MIN_DEPTH, type BathyGrid } from "@/lib/tsunami/bathy";

export const TSUNAMI_LEVELS = ["information", "advisory", "watch"] as const;
export type TsunamiLevel = (typeof TSUNAMI_LEVELS)[number];

/** Le niveau du message pour une hauteur attendue à la côte (m). */
export const levelOf = (heightM: number): TsunamiLevel => (heightM > 0.5 ? "watch" : heightM >= 0.2 ? "advisory" : "information");

/** Ce que la loi de Green multiplie entre un fond de `depth` mètres et le pied de la côte (dix mètres de fond). */
export const shoreFactor = (depth: number): number => Math.pow(Math.max(MIN_DEPTH, depth) / MIN_DEPTH, 0.25);

/** Un point du littoral dont on veut l'heure d'arrivée et la hauteur. */
export interface CoastPoint {
  id: string;
  /** Le nom en français : c'est lui qui part dans le résultat enregistré. */
  name: string;
  ar: string;
  en: string;
  ll: [number, number];
  province: string;
  sea: "atlantic" | "mediterranean";
}

/** Les villes et ports du littoral marocain, du nord au sud puis d'ouest en est. */
export const COAST_POINTS: readonly CoastPoint[] = [
  { id: "tanger", name: "Tanger", ar: "طنجة", en: "Tangier", ll: [-5.81, 35.79], province: "Tanger-Assilah", sea: "atlantic" },
  { id: "asilah", name: "Asilah", ar: "أصيلة", en: "Asilah", ll: [-6.04, 35.47], province: "Tanger-Assilah", sea: "atlantic" },
  { id: "larache", name: "Larache", ar: "العرائش", en: "Larache", ll: [-6.16, 35.2], province: "Larache", sea: "atlantic" },
  { id: "kenitra", name: "Kénitra (Mehdia)", ar: "القنيطرة (المهدية)", en: "Kenitra (Mehdia)", ll: [-6.68, 34.26], province: "Kénitra", sea: "atlantic" },
  { id: "rabat", name: "Rabat-Salé", ar: "الرباط – سلا", en: "Rabat-Salé", ll: [-6.84, 34.04], province: "Rabat", sea: "atlantic" },
  { id: "mohammedia", name: "Mohammédia", ar: "المحمدية", en: "Mohammedia", ll: [-7.39, 33.72], province: "Mohammédia", sea: "atlantic" },
  { id: "casablanca", name: "Casablanca", ar: "الدار البيضاء", en: "Casablanca", ll: [-7.63, 33.61], province: "Casablanca", sea: "atlantic" },
  { id: "el-jadida", name: "El Jadida", ar: "الجديدة", en: "El Jadida", ll: [-8.51, 33.26], province: "El Jadida", sea: "atlantic" },
  { id: "jorf-lasfar", name: "Jorf Lasfar", ar: "الجرف الأصفر", en: "Jorf Lasfar", ll: [-8.64, 33.12], province: "El Jadida", sea: "atlantic" },
  { id: "safi", name: "Safi", ar: "آسفي", en: "Safi", ll: [-9.25, 32.3], province: "Safi", sea: "atlantic" },
  { id: "essaouira", name: "Essaouira", ar: "الصويرة", en: "Essaouira", ll: [-9.78, 31.51], province: "Essaouira", sea: "atlantic" },
  { id: "agadir", name: "Agadir", ar: "أكادير", en: "Agadir", ll: [-9.63, 30.42], province: "Agadir-Ida-Ou-Tanane", sea: "atlantic" },
  { id: "sidi-ifni", name: "Sidi Ifni", ar: "سيدي إفني", en: "Sidi Ifni", ll: [-10.18, 29.38], province: "Sidi Ifni", sea: "atlantic" },
  { id: "tan-tan", name: "Tan-Tan (El Ouatia)", ar: "طانطان (الوطية)", en: "Tan-Tan (El Ouatia)", ll: [-11.34, 28.5], province: "Tan-Tan", sea: "atlantic" },
  { id: "tarfaya", name: "Tarfaya", ar: "طرفاية", en: "Tarfaya", ll: [-12.93, 27.94], province: "Tarfaya", sea: "atlantic" },
  { id: "laayoune", name: "Laâyoune (El Marsa)", ar: "العيون (المرسى)", en: "Laayoune (El Marsa)", ll: [-13.42, 27.09], province: "Laâyoune", sea: "atlantic" },
  { id: "boujdour", name: "Boujdour", ar: "بوجدور", en: "Boujdour", ll: [-14.5, 26.13], province: "Boujdour", sea: "atlantic" },
  { id: "dakhla", name: "Dakhla", ar: "الداخلة", en: "Dakhla", ll: [-15.94, 23.7], province: "Oued Ed-Dahab", sea: "atlantic" },
  { id: "fnideq", name: "M'diq-Fnideq", ar: "المضيق – الفنيدق", en: "M'diq-Fnideq", ll: [-5.33, 35.77], province: "M'diq-Fnideq", sea: "mediterranean" },
  { id: "tetouan", name: "Tétouan (Martil)", ar: "تطوان (مرتيل)", en: "Tetouan (Martil)", ll: [-5.27, 35.62], province: "Tétouan", sea: "mediterranean" },
  { id: "al-hoceima", name: "Al Hoceïma", ar: "الحسيمة", en: "Al Hoceima", ll: [-3.93, 35.25], province: "Al Hoceïma", sea: "mediterranean" },
  { id: "nador", name: "Nador (Beni Ensar)", ar: "الناظور (بني أنصار)", en: "Nador (Beni Ensar)", ll: [-2.93, 35.27], province: "Nador", sea: "mediterranean" },
  { id: "saidia", name: "Saïdia", ar: "السعيدية", en: "Saidia", ll: [-2.23, 35.09], province: "Berkane", sea: "mediterranean" },
];

/** Le nom d'une ville du littoral dans la langue de l'écran. */
export const coastName = (c: Pick<CoastPoint, "name" | "ar" | "en">, lang: Lang): string => (lang === "ar" ? c.ar : lang === "en" ? c.en : c.name);

/** La cellule d'un point, même hors de l'eau ; `null` hors de la grille. */
export function cellOf(g: BathyGrid, lng: number, lat: number): { px: number; py: number } | null {
  const { x, y } = lngLatToTileFrac(lng, lat, g.z);
  const px = Math.floor((x - g.x0) * TILE);
  const py = Math.floor((y - g.y0) * TILE);
  return px < 0 || py < 0 || px >= g.width || py >= g.height ? null : { px, py };
}

/** Rayon (cellules) dans lequel on cherche le rivage devant une ville, puis le long duquel on lit la vague. */
const SNAP = 12;
const ALONG = 3;

/**
 * Le rivage devant un point du littoral : la cellule de côte la plus proche,
 * et celles qui l'entourent. Vide quand le point est hors de la grille ou
 * loin de la mer.
 */
export function shoreNear(g: BathyGrid, lng: number, lat: number): number[] {
  const at = cellOf(g, lng, lat);
  if (!at) return [];
  const w = g.width;
  const onShore = (k: number) => g.depth[k] > 0 && (g.depth[k - 1] <= 0 || g.depth[k + 1] <= 0 || g.depth[k - w] <= 0 || g.depth[k + w] <= 0);
  let best = -1;
  let bestD = Infinity;
  for (let dy = -SNAP; dy <= SNAP; dy++) {
    for (let dx = -SNAP; dx <= SNAP; dx++) {
      const x = at.px + dx;
      const y = at.py + dy;
      if (x < 1 || y < 1 || x >= w - 1 || y >= g.height - 1) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD && onShore(y * w + x)) {
        bestD = d;
        best = y * w + x;
      }
    }
  }
  if (best < 0) return [];
  const bx = best % w;
  const by = (best - bx) / w;
  const out: number[] = [];
  for (let dy = -ALONG; dy <= ALONG; dy++) {
    for (let dx = -ALONG; dx <= ALONG; dx++) {
      const x = bx + dx;
      const y = by + dy;
      if (x < 1 || y < 1 || x >= w - 1 || y >= g.height - 1) continue;
      if (onShore(y * w + x)) out.push(y * w + x);
    }
  }
  return out;
}

/** La valeur du milieu : une cellule de grille isolée ne décide pas de la hauteur devant une ville. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/** Les cellules de mer qui touchent la terre : le trait de côte de la grille. */
export function shoreCells(g: BathyGrid): Int32Array {
  const { width: w, height: h, depth } = g;
  const out: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      if (depth[k] > 0 && (depth[k - 1] <= 0 || depth[k + 1] <= 0 || depth[k - w] <= 0 || depth[k + w] <= 0)) out.push(k);
    }
  }
  return Int32Array.from(out);
}
