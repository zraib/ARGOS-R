// ============================================================================
// IRIS — couleurs de série des graphiques
//
// Un style en ligne et un tracé SVG ne lisent pas une classe Tailwind : il leur
// faut une couleur écrite. Elles sont toutes ICI, et nulle part dans les écrans.
//
// Toutes passent par les variables de `globals.css` (`rgb(var(--…))`) et
// changent seules entre clair et sombre : sur fond sombre, les teintes 500 de
// la palette Tailwind ; sur blanc, un cran plus sombre, pour qu'un trait ou un
// secteur garde 3:1 de contraste. Les couleurs d'ÉTAT ne servent qu'à un état —
// jamais à « la série n° 4 ».
//
// Une marque colorée n'est jamais seule à porter l'information : sa valeur ou
// son libellé est toujours écrit à côté, en encre de texte.
// ============================================================================

export const SERIE = {
  /** État critique. */
  critique: "rgb(var(--serie-critique))",
  /** État tendu. */
  tendu: "rgb(var(--serie-tendu))",
  /** État nominal. */
  nominal: "rgb(var(--serie-nominal))",
  /** Information. */
  info: "rgb(var(--serie-info))",
  /** Série principale sans état : l'or de l'insigne. */
  accent: "rgb(var(--serie-accent))",
  /** Série neutre, « le reste ». */
  neutre: "rgb(var(--gray-400))",
  /** Série à la couleur de la section courante. */
  section: "rgb(var(--sec))",
} as const;

/**
 * Couleurs d'une capacité suivie dans le temps, qui n'est pas un état : la
 * même chose garde la même teinte sur tous les tableaux de bord. Les quatre se
 * distinguent entre elles pour un œil qui confond le rouge et le vert ; chaque
 * courbe porte en plus son propre trait et sa valeur écrite.
 */
export const SERIE_CAPACITE = {
  beds: "rgb(var(--serie-cat-1))",
  shelters: "rgb(var(--serie-cat-2))",
  icu: "rgb(var(--serie-cat-3))",
  morgues: "rgb(var(--serie-cat-4))",
} as const;

/**
 * Vigilance d'un aléa, du vert au rouge. Le vert est discret : c'est l'état de
 * repos, et l'œil doit aller aux trois autres.
 */
export const SERIE_VIGILANCE = {
  1: "rgb(var(--serie-nominal) / 0.28)",
  2: "rgb(var(--vigi-2))",
  3: "rgb(var(--vigi-3))",
  4: "rgb(var(--vigi-4))",
} as const;

/**
 * Grades de dommage EMS-98, du plus léger (1) au plus lourd (5) : les teintes
 * des pastilles de grade — vert, bleu, ambre, rouge, rouge profond (`red-700`).
 */
export const SERIE_GRADES = [SERIE.nominal, SERIE.info, SERIE.tendu, SERIE.critique, "rgb(185 28 28)"] as const;

/**
 * Issues d'une fiche de triage (`GET /analytics`) : les teintes des étapes de
 * l'écran Triage (sur site, en route, admise, laissée libre) ; la catégorie
 * noire à l'encre du texte.
 */
export const SERIE_TRIAGE: Record<string, string> = {
  hospital: SERIE.nominal,
  evacuating: SERIE.info,
  on_site: SERIE.tendu,
  released: SERIE.neutre,
  deceased: "rgb(var(--fg))",
};

/** Étapes des délais (`GET /analytics`) : l'engagement d'une unité à l'or, l'évacuation au bleu. */
export const SERIE_ETAPES: Record<string, string> = {
  alert_accept: SERIE.accent,
  accept_depart: SERIE.accent,
  depart_onsite: SERIE.accent,
  triage_evac: SERIE.info,
  evac_admit: SERIE.info,
};
