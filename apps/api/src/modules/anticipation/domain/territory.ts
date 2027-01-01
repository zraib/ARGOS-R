// ============================================================================
// IRIS — le territoire suivi : provinces, régions, population (domaine pur)
//
// La liste des provinces est donnée par le référentiel de la station (port
// `Territory`) ; ici, ce que le référentiel ne porte pas.
// ============================================================================

/** Une province suivie, au point de son chef-lieu [lng, lat]. */
export interface ProvincePoint {
  name: string;
  region: string;
  ll: [number, number];
}

/** Population légale des régions : recensement général de 2024 (Haut-Commissariat au Plan). */
export const POPULATION_2024: Readonly<Record<string, number>> = {
  "Casablanca-Settat": 7_688_967,
  "Rabat-Salé-Kénitra": 5_132_639,
  "Marrakech-Safi": 4_892_393,
  "Fès-Meknès": 4_467_911,
  "Tanger-Tétouan-Al Hoceïma": 4_030_222,
  "Souss-Massa": 3_020_431,
  "Béni Mellal-Khénifra": 2_525_801,
  "L'Oriental": 2_294_665,
  "Drâa-Tafilalet": 1_655_623,
  "Laâyoune-Sakia El Hamra": 451_028,
  "Guelmim-Oued Noun": 448_685,
  "Dakhla-Oued Ed-Dahab": 219_965,
};

/** Régions sahariennes et présahariennes : sans massif forestier, le feu de forêt n'y est pas suivi. */
const TREELESS: readonly string[] = ["Drâa-Tafilalet", "Laâyoune-Sakia El Hamra", "Guelmim-Oued Noun", "Dakhla-Oued Ed-Dahab"];

export const isWooded = (region: string): boolean => !TREELESS.includes(region);

const RAD = Math.PI / 180;

/** Distance à vol d'oiseau entre deux points [lng, lat], en kilomètres. */
export function kmBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** La province dont le chef-lieu est le plus proche du point. */
export function nearestProvince(ll: readonly [number, number], provinces: readonly ProvincePoint[]): ProvincePoint | null {
  let best: ProvincePoint | null = null;
  let dist = Infinity;
  for (const p of provinces) {
    const d = kmBetween(ll, p.ll);
    if (d < dist) [best, dist] = [p, d];
  }
  return best;
}
