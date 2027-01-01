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
  /** Habitants de la commune au recensement de 2024 (RGPH, Haut-Commissariat au Plan). */
  pop: number;
}

/**
 * Villes choisies à la main : leur nom et leurs coordonnées priment. Chacune
 * est une commune du RGPH 2024 et en porte la population ; cinq s'y écrivent
 * autrement (Mohammadia, Kelâat Sraghna, Taroudannt, Arfoud, Er-Rissani).
 */
const VILLES_REFERENCE: CityDef[] = [
  // — Casablanca-Settat —
  { v: "Casablanca", province: "Casablanca", region: "Casablanca-Settat", ll: [-7.59, 33.57], pop: 3215935 },
  { v: "Mohammedia", province: "Mohammedia", region: "Casablanca-Settat", ll: [-7.38, 33.69], pop: 194358 },
  { v: "El Jadida", province: "El Jadida", region: "Casablanca-Settat", ll: [-8.51, 33.25], pop: 237464 },
  { v: "Settat", province: "Settat", region: "Casablanca-Settat", ll: [-7.62, 33.0], pop: 171556 },
  { v: "Berrechid", province: "Berrechid", region: "Casablanca-Settat", ll: [-7.59, 33.27], pop: 168687 },
  { v: "Azemmour", province: "El Jadida", region: "Casablanca-Settat", ll: [-8.34, 33.29], pop: 42098 },
  { v: "Benslimane", province: "Benslimane", region: "Casablanca-Settat", ll: [-7.12, 33.61], pop: 67317 },
  // — Rabat-Salé-Kénitra —
  { v: "Rabat", province: "Rabat", region: "Rabat-Salé-Kénitra", ll: [-6.84, 34.02], pop: 509916 },
  { v: "Salé", province: "Salé", region: "Rabat-Salé-Kénitra", ll: [-6.8, 34.05], pop: 945101 },
  { v: "Témara", province: "Skhirate-Témara", region: "Rabat-Salé-Kénitra", ll: [-6.91, 33.92], pop: 297098 },
  { v: "Kénitra", province: "Kénitra", region: "Rabat-Salé-Kénitra", ll: [-6.58, 34.26], pop: 507736 },
  { v: "Khémisset", province: "Khémisset", region: "Rabat-Salé-Kénitra", ll: [-6.07, 33.82], pop: 125834 },
  { v: "Sidi Kacem", province: "Sidi Kacem", region: "Rabat-Salé-Kénitra", ll: [-5.71, 34.22], pop: 75037 },
  { v: "Sidi Slimane", province: "Sidi Slimane", region: "Rabat-Salé-Kénitra", ll: [-5.92, 34.26], pop: 95114 },
  // — Marrakech-Safi —
  { v: "Marrakech", province: "Marrakech", region: "Marrakech-Safi", ll: [-8.01, 31.63], pop: 1002697 },
  { v: "Safi", province: "Safi", region: "Marrakech-Safi", ll: [-9.24, 32.3], pop: 323888 },
  { v: "Essaouira", province: "Essaouira", region: "Marrakech-Safi", ll: [-9.77, 31.51], pop: 82962 },
  { v: "Chichaoua", province: "Chichaoua", region: "Marrakech-Safi", ll: [-8.76, 31.54], pop: 38452 },
  { v: "Youssoufia", province: "Youssoufia", region: "Marrakech-Safi", ll: [-8.53, 32.25], pop: 65669 },
  { v: "El Kelâa des Sraghna", province: "El Kelâa des Sraghna", region: "Marrakech-Safi", ll: [-7.41, 32.05], pop: 106418 },
  { v: "Tahannaout", province: "Al Haouz", region: "Marrakech-Safi", ll: [-7.95, 31.36], pop: 16236 },
  { v: "Amizmiz", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.24, 31.22], pop: 13840 },
  { v: "Asni", province: "Al Haouz", region: "Marrakech-Safi", ll: [-7.98, 31.25], pop: 22637 },
  { v: "Ouirgane", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.08, 31.18], pop: 7687 },
  { v: "Talat N'Yaaqoub", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.36, 30.98], pop: 7153 },
  { v: "Moulay Brahim", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.0, 31.29], pop: 11331 },
  // — Fès-Meknès —
  { v: "Fès", province: "Fès", region: "Fès-Meknès", ll: [-4.98, 34.03], pop: 1167842 },
  { v: "Meknès", province: "Meknès", region: "Fès-Meknès", ll: [-5.55, 33.9], pop: 551503 },
  { v: "Azrou", province: "Ifrane", region: "Fès-Meknès", ll: [-5.22, 33.44], pop: 57657 },
  { v: "Ifrane", province: "Ifrane", region: "Fès-Meknès", ll: [-5.11, 33.53], pop: 13964 },
  { v: "Séfrou", province: "Séfrou", region: "Fès-Meknès", ll: [-4.83, 33.83], pop: 86903 },
  { v: "Taza", province: "Taza", region: "Fès-Meknès", ll: [-4.01, 34.21], pop: 150763 },
  { v: "Taounate", province: "Taounate", region: "Fès-Meknès", ll: [-4.64, 34.54], pop: 39114 },
  { v: "El Hajeb", province: "El Hajeb", region: "Fès-Meknès", ll: [-5.37, 33.69], pop: 41359 },
  // — Tanger-Tétouan-Al Hoceïma —
  { v: "Tanger", province: "Tanger-Assilah", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.8, 35.77], pop: 1275428 },
  { v: "Tétouan", province: "Tétouan", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.37, 35.57], pop: 422757 },
  { v: "Larache", province: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-6.15, 35.19], pop: 133731 },
  { v: "Ksar El Kébir", province: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.9, 35.0], pop: 124701 },
  { v: "Al Hoceïma", province: "Al Hoceïma", region: "Tanger-Tétouan-Al Hoceïma", ll: [-3.93, 35.25], pop: 50225 },
  { v: "Chefchaouen", province: "Chefchaouen", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.27, 35.17], pop: 46168 },
  { v: "Ouezzane", province: "Ouezzane", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.58, 34.8], pop: 57737 },
  { v: "Fnideq", province: "M'diq-Fnideq", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.36, 35.85], pop: 77250 },
  { v: "M'diq", province: "M'diq-Fnideq", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.32, 35.68], pop: 67599 },
  // — Souss-Massa —
  { v: "Agadir", province: "Agadir Ida-Outanane", region: "Souss-Massa", ll: [-9.6, 30.42], pop: 504768 },
  { v: "Inezgane", province: "Inezgane-Aït Melloul", region: "Souss-Massa", ll: [-9.53, 30.36], pop: 137512 },
  { v: "Aït Melloul", province: "Inezgane-Aït Melloul", region: "Souss-Massa", ll: [-9.5, 30.34], pop: 210870 },
  { v: "Taroudant", province: "Taroudant", region: "Souss-Massa", ll: [-8.88, 30.47], pop: 83496 },
  { v: "Oulad Teima", province: "Taroudant", region: "Souss-Massa", ll: [-9.21, 30.39], pop: 100284 },
  { v: "Tiznit", province: "Tiznit", region: "Souss-Massa", ll: [-9.73, 29.7], pop: 86595 },
  { v: "Biougra", province: "Chtouka-Aït Baha", region: "Souss-Massa", ll: [-9.37, 30.21], pop: 50626 },
  { v: "Tafraout", province: "Tiznit", region: "Souss-Massa", ll: [-8.97, 29.72], pop: 6124 },
  // — L'Oriental —
  { v: "Oujda", province: "Oujda-Angad", region: "L'Oriental", ll: [-1.91, 34.68], pop: 506224 },
  { v: "Nador", province: "Nador", region: "L'Oriental", ll: [-2.93, 35.17], pop: 158202 },
  { v: "Berkane", province: "Berkane", region: "L'Oriental", ll: [-2.32, 34.92], pop: 99069 },
  { v: "Taourirt", province: "Taourirt", region: "L'Oriental", ll: [-2.89, 34.41], pop: 100402 },
  { v: "Jerada", province: "Jerada", region: "L'Oriental", ll: [-2.16, 34.31], pop: 41014 },
  { v: "Guercif", province: "Guercif", region: "L'Oriental", ll: [-3.35, 34.23], pop: 80703 },
  { v: "Bouarfa", province: "Figuig", region: "L'Oriental", ll: [-1.95, 32.53], pop: 30068 },
  // — Béni Mellal-Khénifra —
  { v: "Béni Mellal", province: "Béni Mellal", region: "Béni Mellal-Khénifra", ll: [-6.35, 32.34], pop: 209594 },
  { v: "Khouribga", province: "Khouribga", region: "Béni Mellal-Khénifra", ll: [-6.91, 32.88], pop: 195931 },
  { v: "Khénifra", province: "Khénifra", region: "Béni Mellal-Khénifra", ll: [-5.67, 32.94], pop: 123738 },
  { v: "Fquih Ben Salah", province: "Fquih Ben Salah", region: "Béni Mellal-Khénifra", ll: [-6.69, 32.5], pop: 97380 },
  { v: "Azilal", province: "Azilal", region: "Béni Mellal-Khénifra", ll: [-6.57, 31.96], pop: 48138 },
  { v: "Kasba Tadla", province: "Béni Mellal", region: "Béni Mellal-Khénifra", ll: [-6.27, 32.6], pop: 48172 },
  // — Drâa-Tafilalet —
  { v: "Errachidia", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.42, 31.93], pop: 97687 },
  { v: "Ouarzazate", province: "Ouarzazate", region: "Drâa-Tafilalet", ll: [-6.89, 30.92], pop: 79218 },
  { v: "Midelt", province: "Midelt", region: "Drâa-Tafilalet", ll: [-4.74, 32.68], pop: 62648 },
  { v: "Tinghir", province: "Tinghir", region: "Drâa-Tafilalet", ll: [-5.53, 31.51], pop: 44239 },
  { v: "Zagora", province: "Zagora", region: "Drâa-Tafilalet", ll: [-5.84, 30.33], pop: 42294 },
  { v: "Erfoud", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.23, 31.43], pop: 28912 },
  { v: "Rissani", province: "Errachidia", region: "Drâa-Tafilalet", ll: [-4.26, 31.28], pop: 4353 },
  // — Guelmim-Oued Noun —
  { v: "Guelmim", province: "Guelmim", region: "Guelmim-Oued Noun", ll: [-10.06, 28.99], pop: 126729 },
  { v: "Tan-Tan", province: "Tan-Tan", region: "Guelmim-Oued Noun", ll: [-11.1, 28.44], pop: 76134 },
  { v: "Sidi Ifni", province: "Sidi Ifni", region: "Guelmim-Oued Noun", ll: [-10.17, 29.38], pop: 22696 },
  { v: "Assa", province: "Assa-Zag", region: "Guelmim-Oued Noun", ll: [-9.43, 28.61], pop: 15601 },
  // — Laâyoune-Sakia El Hamra —
  { v: "Laâyoune", province: "Laâyoune", region: "Laâyoune-Sakia El Hamra", ll: [-13.2, 27.15], pop: 262791 },
  { v: "Boujdour", province: "Boujdour", region: "Laâyoune-Sakia El Hamra", ll: [-14.48, 26.13], pop: 57360 },
  { v: "Es-Semara", province: "Es-Semara", region: "Laâyoune-Sakia El Hamra", ll: [-11.67, 26.74], pop: 56607 },
  { v: "Tarfaya", province: "Tarfaya", region: "Laâyoune-Sakia El Hamra", ll: [-12.93, 27.94], pop: 11030 },
  // — Dakhla-Oued Ed-Dahab —
  { v: "Dakhla", province: "Oued Ed-Dahab (Dakhla)", region: "Dakhla-Oued Ed-Dahab", ll: [-15.94, 23.68], pop: 165463 },
  { v: "Aousserd", province: "Aousserd", region: "Dakhla-Oued Ed-Dahab", ll: [-14.33, 22.55], pop: 3855 },
];

const REGION_OF = new Map(PROVINCES_MA.map((p) => [p.v, p.region]));

/** Toutes les communes du Royaume : les villes du référentiel puis les autres, triées par nom. */
export const CITIES_MA: CityDef[] = [
  ...VILLES_REFERENCE,
  ...COMMUNES_MA.map(([v, province, lon, lat, pop]): CityDef => ({ v, province, region: REGION_OF.get(province) ?? "", ll: [lon, lat], pop })),
].sort((a, b) => a.v.localeCompare(b.v, "fr"));
