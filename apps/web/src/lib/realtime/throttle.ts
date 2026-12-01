// Relectures poussées par le flux temps réel : jamais plus d'une par fenêtre.

/** Intervalle minimal entre deux relectures du domaine poussées par le flux. */
export const DOMAIN_RELOAD_MS = 3_000;

/**
 * Relit le domaine au plus une fois par `DOMAIN_RELOAD_MS` : une rafale de
 * changements (un hôpital mis à jour lit par lit, dix victimes saisies) donne
 * une relecture tout de suite, puis une seule à la fin de la fenêtre.
 */
export function throttledReload(reload: () => void, now: () => number = Date.now) {
  let last = -Infinity;
  let pending: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (pending) return;
    const wait = last + DOMAIN_RELOAD_MS - now();
    if (wait <= 0) {
      last = now();
      reload();
      return;
    }
    pending = setTimeout(() => {
      pending = null;
      last = now();
      reload();
    }, wait);
  };
}
