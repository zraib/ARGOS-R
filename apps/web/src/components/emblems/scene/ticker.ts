// Une seule boucle d'animation pour tous les emblèmes de la page.
//
// Quatre scènes, c'est quatre rendus par image : à 60 images par seconde ce
// serait du gaspillage pour un mouvement aussi lent. La boucle plafonne donc
// vers 30, s'arrête quand l'onglet est caché et quand plus personne n'écoute.

type Tick = (now: number) => void;

/** Écart minimal entre deux rendus. Un peu sous 1000/30 : la synchro verticale n'est jamais exacte. */
const MIN_INTERVAL = 1000 / 30 - 4;

const listeners = new Set<Tick>();
let raf = 0;
let last = 0;

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  if (now - last < MIN_INTERVAL) return;
  last = now;
  listeners.forEach((fn) => fn(now));
}

function wake() {
  if (raf === 0 && listeners.size > 0 && !document.hidden) raf = requestAnimationFrame(frame);
}

function sleep() {
  if (raf !== 0) cancelAnimationFrame(raf);
  raf = 0;
}

function onVisibility() {
  if (document.hidden) sleep();
  else wake();
}

/** Abonne `fn` à la boucle ; rend la fonction de désabonnement. */
export function subscribe(fn: Tick): () => void {
  if (listeners.size === 0) document.addEventListener("visibilitychange", onVisibility);
  listeners.add(fn);
  wake();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      sleep();
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
