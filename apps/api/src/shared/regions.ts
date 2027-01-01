// ============================================================================
// IRIS — les douze régions du Royaume, du nord au sud
//
// Le référentiel des provinces (`modules/domain/provinces.data.ts`) porte les
// mêmes noms ; un test vérifie que les deux listes se répondent.
// ============================================================================

export const REGIONS = [
  "Tanger-Tétouan-Al Hoceïma",
  "L'Oriental",
  "Fès-Meknès",
  "Rabat-Salé-Kénitra",
  "Béni Mellal-Khénifra",
  "Casablanca-Settat",
  "Marrakech-Safi",
  "Drâa-Tafilalet",
  "Souss-Massa",
  "Guelmim-Oued Noun",
  "Laâyoune-Sakia El Hamra",
  "Dakhla-Oued Ed-Dahab",
] as const;

export type Region = (typeof REGIONS)[number];
