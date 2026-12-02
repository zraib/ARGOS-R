// ============================================================================
// IRIS — couleurs de série des graphiques
//
// Un style en ligne et un tracé SVG ne lisent pas une classe Tailwind : il leur
// faut une couleur écrite. Elles sont toutes ICI, et nulle part dans les écrans.
//
// - Les teintes qui suivent le thème passent par les variables de
//   `globals.css` (`rgb(var(--…))`) : elles changent seules entre clair et sombre.
// - Les couleurs d'ÉTAT reprennent les valeurs de la palette Tailwind
//   (`danger-500`, `amber-500`, `emerald-500`, `blue-500`), les mêmes dans les
//   deux thèmes. Elles ne servent qu'à un état — jamais à « la série n° 4 ».
//
// Une marque colorée n'est jamais seule à porter l'information : sa valeur ou
// son libellé est toujours écrit à côté, en encre de texte.
// ============================================================================

export const SERIE = {
  /** État critique — `danger-500`. */
  critique: "rgb(239 68 68)",
  /** État tendu — `amber-500`. */
  tendu: "rgb(245 158 11)",
  /** État nominal — `emerald-500`. */
  nominal: "rgb(16 185 129)",
  /** Information — `blue-500`. */
  info: "rgb(59 130 246)",
  /** Série principale sans état : l'or de l'insigne. */
  accent: "rgb(var(--accent-fill))",
  /** Série neutre, « le reste ». */
  neutre: "rgb(var(--gray-400))",
  /** Série à la couleur de la section courante. */
  section: "rgb(var(--sec))",
} as const;

export type SerieKey = keyof typeof SERIE;

/**
 * Grades de dommage EMS-98, du plus léger (1) au plus lourd (5) : les teintes
 * des pastilles de grade — vert, bleu, ambre, rouge, rouge profond (`red-700`).
 */
export const SERIE_GRADES = [SERIE.nominal, SERIE.info, SERIE.tendu, SERIE.critique, "rgb(185 28 28)"] as const;
