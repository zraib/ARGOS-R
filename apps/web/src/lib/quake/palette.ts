// ============================================================================
// IRIS — les teintes d'un séisme simulé (ADR 0104)
//
// Une teinte par degré, du jaune au rouge sombre : les mêmes repères que la
// vigilance, qui est jaune au degré IV, orange au degré VI, rouge au degré VIII.
// La teinte ne dit jamais seule : la carte écrit le degré sur chaque zone, et
// le panneau le redit avec ce qu'il veut dire.
// ============================================================================

/** Du degré IV au degré VIII, le plus fort que l'équation donne dans les bornes du registre. */
const DEGREE_RGB: Readonly<Record<number, readonly [number, number, number]>> = {
  4: [253, 224, 71],
  5: [250, 190, 21],
  6: [245, 140, 11],
  7: [234, 88, 12],
  8: [190, 24, 24],
};

export const degreeRgb = (degree: number): readonly [number, number, number] => DEGREE_RGB[Math.min(8, Math.max(4, Math.round(degree)))];
export const degreeColor = (degree: number): string => `rgb(${degreeRgb(degree).join(",")})`;

/** Le point d'une commune secouée : une encre sombre, lisible sur chaque teinte de zone. */
export const TOWN_COLOR = "#1e293b";

/** Le point de l'épicentre. */
export const EPICENTRE_COLOR = "#7f1d1d";
