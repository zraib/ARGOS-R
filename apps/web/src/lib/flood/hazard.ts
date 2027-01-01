// ============================================================================
// IRIS — le danger d'une eau qui coule : pour qui, à quelle hauteur, à quelle vitesse
//
// Une hauteur d'eau ne dit pas tout : trente centimètres qui courent emportent
// une voiture. Les six classes sont celles du guide australien de gestion du
// risque d'inondation (Australian Disaster Resilience Guideline 7-3, « Flood
// Hazard », AIDR 2017), tirées des essais rassemblés par Smith, Davey et Cox
// (2014, rapport WRL 2014/07, université de Nouvelle-Galles du Sud). Chaque
// classe se borne par une hauteur, une vitesse et leur produit ; une cellule
// prend la première classe dont elle tient les trois bornes. Pur.
// ============================================================================

/** De 1 (sans danger général) à 6 (tout bâtiment menacé de ruine). */
export type HazardClass = 1 | 2 | 3 | 4 | 5 | 6;
export const HAZARD_CLASSES: readonly HazardClass[] = [1, 2, 3, 4, 5, 6];

/** Les bornes hautes des classes 1 à 5 : hauteur (m), vitesse (m/s), produit (m²/s). Au-delà : classe 6. */
export const HAZARD_LIMITS: readonly { d: number; v: number; dv: number }[] = [
  { d: 0.3, v: 2, dv: 0.3 },
  { d: 0.5, v: 2, dv: 0.6 },
  { d: 1.2, v: 2, dv: 0.6 },
  { d: 2, v: 2, dv: 1 },
  { d: 4, v: 4, dv: 4 },
];

/** À partir de cette classe, l'eau est dangereuse à pied — d'abord pour les enfants et les personnes âgées. */
export const UNSAFE_FROM: HazardClass = 3;

/** La classe de danger d'une eau de cette hauteur (m) qui coule à cette vitesse (m/s). */
export function hazardClass(depth: number, speed: number): HazardClass {
  const dv = depth * speed;
  for (let k = 0; k < HAZARD_LIMITS.length; k++) {
    const l = HAZARD_LIMITS[k];
    if (depth <= l.d && speed <= l.v && dv <= l.dv) return (k + 1) as HazardClass;
  }
  return 6;
}

/**
 * Une teinte par classe : du bleu pâle au carmin, de plus en plus sombre, pour
 * que l'ordre se lise aussi sans distinguer les teintes. La légende porte
 * toujours la classe en toutes lettres.
 */
export const HAZARD_RGB: readonly (readonly [number, number, number])[] = [
  [170, 214, 245],
  [96, 170, 236],
  [40, 112, 214],
  [88, 70, 196],
  [150, 40, 150],
  [116, 12, 60],
];
