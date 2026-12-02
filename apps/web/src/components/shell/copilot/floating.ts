// ============================================================================
// Boutons flottants (Copilot, conversations) : une seule forme
//
// Ils se posent au bas de CHAQUE écran, par-dessus le contenu. Deux disques
// de 48 px sur fond de surface, sans halo ni aplat : l'accent d'un écran reste
// son action principale, pas ce qui flotte au-dessus d'elle. Seul le
// pictogramme les distingue — or pour l'assistant, neutre pour les messages.
// ============================================================================

/** Diamètre d'un bouton flottant (px). */
export const FAB_SIZE = 48;

/** Le disque. Le survol passe par le `group` du bouton qui le porte. */
export const FAB_DISC =
  "relative flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-surface shadow-raised transition-[border-color,color,transform] duration-150 group-hover:-translate-y-0.5 group-active:translate-y-0 motion-reduce:group-hover:translate-y-0 dark:bg-surface-3";

/** Compteur posé sur le disque. La couleur de fond est donnée par l'appelant. */
export const FAB_BADGE =
  "absolute -end-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold leading-none ring-2 ring-app";

/**
 * Bulle d'aide AU-DESSUS du bouton (à côté, elle recouvrirait son voisin).
 * Masquée sous `sm` : au doigt il n'y a pas de survol, et elle débordait de
 * l'écran à 375 px.
 */
export const FAB_TIP =
  "pointer-events-none absolute bottom-full end-0 mb-2 hidden whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg opacity-0 shadow-raised transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 sm:block";
