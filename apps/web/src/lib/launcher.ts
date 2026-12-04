// ============================================================================
// lib/launcher.ts — la fenêtre des quatre sections, posée sur le globe
//
// L'accueil est le globe ; les sections s'ouvrent dans une fenêtre posée
// par-dessus (`components/home/SectionLauncher.tsx`). La carte doit savoir
// quelle part de l'écran cette fenêtre recouvre, pour garder le Maroc dans la
// partie visible : elle la mesure ici, sur l'élément lui-même, plutôt que de
// recopier des largeurs CSS qui finiraient par diverger.
// ============================================================================

/** `id` de la fenêtre des sections dans le DOM. */
export const LAUNCHER_ID = "iris-launcher";

/** Marge laissée entre la fenêtre et la partie utile de la carte, en pixels. */
const MARGE = 24;

export interface LauncherInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const AUCUNE: LauncherInset = { top: 0, right: 0, bottom: 0, left: 0 };

/** Rectangle à l'écran, tel que le rend `getBoundingClientRect`. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * Marge que la fenêtre `panel` impose à la caméra d'une carte occupant
 * `container`. Fonction pure, testée : `launcherInset` ne fait que mesurer.
 *
 * Sur grand écran la fenêtre est ancrée à gauche (ou à droite en arabe) : la
 * marge est latérale. Sur téléphone c'est une feuille posée en bas, qui couvre
 * presque toute la largeur : la marge est basse.
 */
export function insetBetween(container: Rect, panel: Rect): LauncherInset {
  if (panel.width === 0 || panel.height === 0) return AUCUNE;
  if (panel.width >= container.width * 0.8) {
    return { ...AUCUNE, bottom: Math.max(0, container.bottom - panel.top + MARGE) };
  }
  const aGauche = panel.left - container.left < container.right - panel.right;
  return aGauche
    ? { ...AUCUNE, left: Math.max(0, panel.right - container.left + MARGE) }
    : { ...AUCUNE, right: Math.max(0, container.right - panel.left + MARGE) };
}

/**
 * Part du conteneur de carte recouverte par la fenêtre des sections, à passer
 * en `padding` à la caméra MapLibre (`easeTo`, `flyTo`, `jumpTo`). Fenêtre
 * absente ou fermée : aucune marge.
 */
export function launcherInset(container: HTMLElement | null): LauncherInset {
  if (!container || typeof document === "undefined") return AUCUNE;
  const el = document.getElementById(LAUNCHER_ID);
  if (!el) return AUCUNE;
  return insetBetween(container.getBoundingClientRect(), el.getBoundingClientRect());
}
