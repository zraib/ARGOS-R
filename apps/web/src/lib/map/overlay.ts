// Habillage commun de tout ce qui flotte sur la carte : rail d'outils,
// commutateurs de vue, panneaux, lecture des coordonnées, rose des vents.
//
// Une seule surface, tirée des tokens du thème : elle change donc seule entre
// sombre et clair. Presque opaque et floutée — sur de l'imagerie satellite, un
// panneau translucide laisserait le relief passer sous le texte.
export const MAP_SURFACE = "border border-line-strong bg-surface/95 shadow-raised backdrop-blur-md";

/** Tuile en retrait à l'intérieur d'un panneau (résultat, relevé, encart). */
export const MAP_WELL = "rounded-lg border border-line bg-surface-2";

/**
 * Bouton d'icône posé sur la carte : 40 px au bureau, 44 px au doigt. L'anneau
 * de focus est rentré de 2 px — les boutons vivent dans des groupes à coins
 * arrondis qui rognent tout ce qui dépasse.
 */
export const MAP_ICON_BTN =
  "flex h-11 w-11 shrink-0 items-center justify-center text-fg-2 transition-colors duration-150 hover:bg-surface-3 hover:text-fg focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 lg:h-10 lg:w-10";

/** État actif d'une commande de carte : l'accent, en fond teinté et en texte. */
export const MAP_BTN_ON = "bg-accent-fill/20 text-accent hover:bg-accent-fill/25 hover:text-accent";

/** Champ compact d'un panneau : 36 px au bureau ; 44 px et 16 px de corps au doigt (en deçà, iOS zoome à la mise au point). */
export const MAP_FIELD = "input-champ h-11 px-3 py-0 text-base lg:h-9 lg:text-[13px]";
