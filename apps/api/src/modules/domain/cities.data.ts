// ============================================================================
// ARGOS — référentiel des villes/communes (localisation fine des incidents)
// Villes principales et localités pertinentes en gestion de catastrophe, avec
// leur province et leur région de rattachement, et des coordonnées
// géographiques approximatives.
// Complète le référentiel des provinces (chef-lieux) pour la déclaration.
// Les autres communes du Royaume viennent de `communes.data.ts` : la liste
// servie (`CITIES_MA`) les réunit, triée par nom, pour que chaque province
// propose TOUTES ses communes et non deux ou trois villes.
// ============================================================================

import { COMMUNES_MA } from "@/modules/domain/communes.data";
import { PROVINCES_MA } from "@/modules/domain/provinces.data";

export interface CityDef {
  v: string;
  /**
   * Province ou préfecture de rattachement — nom EXACT d'une entrée de
   * `PROVINCES_MA`. C'est ce lien qui permet de ne proposer, une province
   * choisie, que ses villes : la région seule mettait Marrakech et Essaouira
   * dans la même liste alors que 170 km les séparent.
   */
  province: string;
  region: string;
  ll: [number, number];
}

/** Villes choisies à la main : leur nom et leurs coordonnées priment. */
const VILLES_REFERENCE: CityDef[] = [
  // — Casablanca-Settat —
  { v: "Casablanca", province: "Casablanca", region: "Casablanca-Settat", ll: [-7.59, 33.57] },
  { v: "Mohammedia", province: "Mohammedia", region: "Casablanca-Settat", ll: [-7.38, 33.69] },
  { v: "El Jadida", province: "El Jadida", region: "Casablanca-Settat", ll: [-8.51, 33.25] },
  { v: "Settat", province: "Settat", region: "Casablanca-Settat", ll: [-7.62, 33.0] },
  { v: "Berrechid", province: "Berrechid", region: "Casablanca-Settat", ll: [-7.59, 33.27] },
  { v: "Azemmour", province: "El Jadida", region: "Casablanca-Settat", ll: [-8.34, 33.29] },
  { v: "Benslimane", province: "Benslimane", region: "Casablanca-Settat", ll: [-7.12, 33.61] },
  // — Rabat-Salé-Kénitra —
  { v: "Rabat", province: "Rabat", region: "Rabat-Salé-Kénitra", ll: [-6.84, 34.02] },
  { v: "Salé", province: "Salé", region: "Rabat-Salé-Kénitra", ll: [-6.8, 34.05] },
  { v: "Témara", province: "Skhirate-Témara", region: "Rabat-Salé-Kénitra", ll: [-6.91, 33.92] },
  { v: "Kénitra", province: "Kénitra", region: "Rabat-Salé-Kénitra", ll: [-6.58, 34.26] },
  { v: "Khémisset", province: "Khémisset", region: "Rabat-Salé-Kénitra", ll: [-6.07, 33.82] },
  { v: "Sidi Kacem", province: "Sidi Kacem", region: "Rabat-Salé-Kénitra", ll: [-5.71, 34.22] },
  { v: "Sidi Slimane", province: "Sidi Slimane", region: "Rabat-Salé-Kénitra", ll: [-5.92, 34.26] },
  // — Marrakech-Safi —
  { v: "Marrakech", province: "Marrakech", region: "Marrakech-Safi", ll: [-8.01, 31.63] },
  { v: "Safi", province: "Safi", region: "Marrakech-Safi", ll: [-9.24, 32.3] },
  { v: "Essaouira", province: "Essaouira", region: "Marrakech-Safi", ll: [-9.77, 31.51] },
  { v: "Chichaoua", province: "Chichaoua", region: "Marrakech-Safi", ll: [-8.76, 31.54] },
  { v: "Youssoufia", province: "Youssoufia", region: "Marrakech-Safi", ll: [-8.53, 32.25] },
  { v: "El Kelâa des Sraghna", province: "El Kelâa des Sraghna", region: "Marrakech-Safi", ll: [-7.41, 32.05] },
  { v: "Tahannaout", province: "Al Haouz", region: "Marrakech-Safi", ll: [-7.95, 31.36] },
  { v: "Amizmiz", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.24, 31.22] },
  { v: "Asni", province: "Al Haouz", region: "Marrakech-Safi", ll: [-7.98, 31.25] },
  { v: "Ouirgane", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.08, 31.18] },
  { v: "Talat N'Yaaqoub", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.36, 30.98] },
  { v: "Moulay Brahim", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.0, 31.29] },
  // — Fès-Meknès —
  { v: "Fès", province: "Fès", region: "Fès-Meknès", ll: [-4.98, 34.03] },
  { v: "Meknès", province: "Meknès", region: "Fès-Meknès", ll: [-5.55, 33.9] },
  { v: "Azrou", province: "Ifrane", region: "Fès-Meknès", ll: [-5.22, 33.44] },
  { v: "Ifrane", province: "Ifrane", region: "Fès-Meknès", ll: [-5.11, 33.53] },
  { v: "Séfrou", province: "Séfrou", region: "Fès-Meknès", ll: [-4.83, 33.83] },
  { v: "Taza", province: "Taza", region: "Fès-Meknès", ll: [-4.01, 34.21] },
  { v: "Taounate", province: "Taounate", region: "Fès-Meknès", ll: [-4.64, 34.54] },
  { v: "El Hajeb", province: "El Hajeb", region: "Fès-Meknès", ll: [-5.37, 33.69] },
  // — Tanger-Tétouan-Al Hoceïma —
  { v: "Tanger", province: "Tanger-Assilah", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.8, 35.77] },
  { v: "Tétouan", province: "Tétouan", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.37, 35.57] },
  { v: "Larache", province: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-6.15, 35.19] },
  { v: "Ksar El Kébir", province: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.9, 35.0] },
  { v: "Al Hoceïma", province: "Al Hoceïma", region: "Tanger-Tétouan-Al Hoceïma", ll: [-3.93, 35.25] },
  { v: "Chefchaouen", province: "Chefchaouen", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.27, 35.17] },
  { v: "Ouezzane", province: "Ouezzane", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.58, 34.8] },
  { v: "Fnideq", province: "M'diq-Fnideq", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.36, 35.85] },
  { v: "M'diq", province: "M'diq-Fnideq", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.32, 35.68] },
  // — Souss-Massa —
  { v: "Agadir", province: "Agadir Ida-Outanane", region: "Souss-Massa", ll: [-9.6, 30.42] },
  { v: "Inezgane", province: "Inezgane-Aït Melloul", region: "Souss-Massa", ll: [-9.53, 30.36] },
  { v: "Aït Melloul", province: "Inezgane-Aït Melloul", region: "Souss-Massa", ll: [-9.5, 30.34] },
  { v: "Taroudant", province: "Taroudant", region: "Souss-Massa", ll: [-8.88, 30.47] },
  { v: "Oulad Teima", province: "Taroudant", region: "Souss-Massa", ll: [-9.21, 30.39] },
  { v: "Tiznit", province: "Tiznit", region: "Souss-Massa", ll: [-9.73, 29.7] },
  { v: "Biougra", province: "Chtouka-Aït Baha", region: "Souss-Massa", ll: [-9.37, 30.21] },
  { v: "Tafraout", province: "Tiznit", region: "Souss-Massa", ll: [-8.97, 29.72] },
  // — L'Oriental —
  { v: "Oujda", province: "Oujda-Angad", region: "L'Oriental", ll: [-1.91, 34.68] },
  { v: "Nador", province: "Nador", region: "L'Oriental", ll: [-2.93, 35.17] },
  { v: "Berkane", province: "Berkane", region: "L'Oriental", ll: [-2.32, 34.92] },
  { v: "Taourirt", province: "Taourirt", region: "L'Oriental", ll: [-2.89, 34.41] },
  { v: "Jerada", province: "Jerada", region: "L'Oriental", ll: [-2.16, 34.31] },
  { v: "Guercif", province: "Guercif", region: "L'Oriental", ll: [-3.35, 34.23] },
  { v: "Bouarfa", province: "Figuig", region: "L'Oriental", ll: [-1.95, 32.53] },
  // — Béni Mellal-Khénifra —
  { v: "Béni Mellal", province: "Béni Mellal", region: "Béni Mellal-Khénifra", ll: [-6.35, 32.34] },
  { v: "Khouribga", province: "Khouribga", region: "Béni Mellal-Khénifra", ll: [-6.91, 32.88] },
  { v: "Khénifra", province: "Khénifra", region: "Béni Mellal-Khénifra", ll: [-5.67, 32.94] },
  { v: "Fquih Ben Salah", province: "Fquih Ben Salah", region: "Béni Mellal-Khénifra", ll: [-6.69, 32.5] },
  { v: "Azilal", province: "Azilal", region: "Béni Mellal-Khénifra", ll: [-6.57, 31.96] },
  { v: "Kasba Tadla", province: "Béni Mellal", region: "Béni Mellal-Khénifra", ll: [-6.27, 32.6] },
  // — Drâa-Tafilalet —
  { v: "Errachidia", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.42, 31.93] },
  { v: "Ouarzazate", province: "Ouarzazate", region: "Drâa-Tafilalet", ll: [-6.89, 30.92] },
  { v: "Midelt", province: "Midelt", region: "Drâa-Tafilalet", ll: [-4.74, 32.68] },
  { v: "Tinghir", province: "Tinghir", region: "Drâa-Tafilalet", ll: [-5.53, 31.51] },
  { v: "Zagora", province: "Zagora", region: "Drâa-Tafilalet", ll: [-5.84, 30.33] },
  { v: "Erfoud", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.23, 31.43] },
  { v: "Rissani", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.26, 31.28] },
  // — Guelmim-Oued Noun —
  { v: "Guelmim", province: "Guelmim", region: "Guelmim-Oued Noun", ll: [-10.06, 28.99] },
  { v: "Tan-Tan", province: "Tan-Tan", region: "Guelmim-Oued Noun", ll: [-11.1, 28.44] },
  { v: "Sidi Ifni", province: "Sidi Ifni", region: "Guelmim-Oued Noun", ll: [-10.17, 29.38] },
  { v: "Assa", province: "Assa-Zag", region: "Guelmim-Oued Noun", ll: [-9.43, 28.61] },
  // — Laâyoune-Sakia El Hamra —
  { v: "Laâyoune", province: "Laâyoune", region: "Laâyoune-Sakia El Hamra", ll: [-13.2, 27.15] },
  { v: "Boujdour", province: "Boujdour", region: "Laâyoune-Sakia El Hamra", ll: [-14.48, 26.13] },
  { v: "Es-Semara", province: "Es-Semara", region: "Laâyoune-Sakia El Hamra", ll: [-11.67, 26.74] },
  { v: "Tarfaya", province: "Tarfaya", region: "Laâyoune-Sakia El Hamra", ll: [-12.93, 27.94] },
  // — Dakhla-Oued Ed-Dahab —
  { v: "Dakhla", province: "Oued Ed-Dahab (Dakhla)", region: "Dakhla-Oued Ed-Dahab", ll: [-15.94, 23.68] },
  { v: "Aousserd", province: "Aousserd", region: "Dakhla-Oued Ed-Dahab", ll: [-14.33, 22.55] },
];

const REGION_OF = new Map(PROVINCES_MA.map((p) => [p.v, p.region]));

/** Toutes les communes du Royaume : les villes du référentiel puis les autres, triées par nom. */
export const CITIES_MA: CityDef[] = [
  ...VILLES_REFERENCE,
  ...COMMUNES_MA.map(([v, province, lon, lat]): CityDef => ({ v, province, region: REGION_OF.get(province) ?? "", ll: [lon, lat] })),
].sort((a, b) => a.v.localeCompare(b.v, "fr"));
