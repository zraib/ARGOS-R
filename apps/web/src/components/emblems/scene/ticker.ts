// Une seule boucle d'animation pour tous les emblèmes de la page.
//
// Quatre scènes, c'est quatre rendus par image : à 60 images par seconde ce
// serait du gaspillage pour un mouvement aussi lent. La boucle plafonne donc
// vers 30, s'arrête quand l'onglet est caché et quand plus personne n'écoute.
//
// La PREMIÈRE image d'une scène coûte bien plus que les suivantes (envoi des
// géométries, carte d'ombre) : les scènes entrent dans la boucle une par
// image, au lieu de bloquer ensemble le fil principal.

type Tick = (now: number) => void;

/** Écart minimal entre deux rendus. Un peu sous 1000/30 : la synchro verticale n'est jamais exacte. */
const MIN_INTERVAL = 1000 / 30 - 4;

const listeners = new Set<Tick>();
/** Abonnés qui n'ont pas encore dessiné, dans l'ordre d'arrivée. */
const waiting: Tick[] = [];
let raf = 0;
let last = 0;

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  const newcomer = waiting.shift();
  if (newcomer) {
    // Cette image est la sienne : les autres scènes reprennent à la suivante.
    listeners.add(newcomer);
    newcomer(now);
    return;
  }
  if (now - last < MIN_INTERVAL) return;
  last = now;
  listeners.forEach((fn) => fn(now));
}

function wake() {
  if (raf === 0 && listeners.size + waiting.length > 0 && !document.hidden) raf = requestAnimationFrame(frame);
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
  if (listeners.size + waiting.length === 0) document.addEventListener("visibilitychange", onVisibility);
  waiting.push(fn);
  wake();
  return () => {
    listeners.delete(fn);
    const k = waiting.indexOf(fn);
    if (k >= 0) waiting.splice(k, 1);
    if (listeners.size + waiting.length === 0) {
      sleep();
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
