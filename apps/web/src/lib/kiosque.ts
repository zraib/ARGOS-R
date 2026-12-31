// ============================================================================
// lib/kiosque.ts — la plateforme en plein écran (mode kiosque)
//
// IRIS s'ouvre en plein écran : c'est un poste de commandement, pas un onglet.
// Un navigateur n'autorise pas une page à prendre l'écran toute seule au
// chargement ; il l'accorde au premier geste de l'opérateur. On prend donc
// l'écran à ce premier geste (le clic ou la frappe sur l'écran de connexion),
// puis après chaque rechargement. Un poste lancé par le raccourci « kiosque »
// (deploy/kiosque) ou l'application installée s'ouvre directement en plein
// écran : il n'y a alors rien à demander.
//
// Trois règles :
//   • qui sort volontairement (le bouton, ou Échap hors d'une fenêtre) n'est
//     pas repris de force : l'onglet reste fenêtré jusqu'à ce qu'on le demande ;
//   • qui est sorti SANS le vouloir (Échap destiné à fermer une fenêtre, un
//     sélecteur de fichier, un lien ouvert ailleurs) retrouve le plein écran au
//     geste suivant ;
//   • le poste peut refuser l'ouverture automatique (Profil → Préférences).
//
// La décision est une fonction pure, testée ; le reste parle au navigateur.
// ============================================================================

/** Réglage de CE poste (localStorage) : « off » coupe l'ouverture automatique. */
export const KIOSK_KEY = "iris_plein_ecran";
/** L'onglet est sorti volontairement du plein écran (sessionStorage). */
const LEFT_KEY = "iris_plein_ecran_quitte";
/** En deçà de cette largeur (téléphone), rien d'automatique : le clavier virtuel et le plein écran se gênent. */
const LARGEUR_MIN = 768;
/** Délai pendant lequel une sortie s'explique par le sélecteur de fichier ou le lien qu'on vient d'ouvrir. */
const FENETRE_EXTERNE_MS = 120_000;

export interface KioskState {
  /** Le navigateur sait mettre la page en plein écran. */
  possible: boolean;
  /** La page occupe tout l'écran (API, touche F11, ou poste lancé en kiosque). */
  actif: boolean;
  /** Le poste ouvre IRIS en plein écran de lui-même. */
  auto: boolean;
}

/** Ce qu'on sait d'une sortie du plein écran qui n'est pas passée par le bouton. */
export interface SortieContexte {
  /** Une boîte de dialogue était ouverte : Échap lui était destiné. */
  dialogueOuvert: boolean;
  /** Temps écoulé depuis l'ouverture d'un sélecteur de fichier ou d'un lien externe, en ms. */
  depuisFenetreExterne: number | null;
}

/** Une sortie subie se répare au geste suivant ; une sortie voulue se respecte. */
export function sortieInvolontaire(ctx: SortieContexte): boolean {
  return ctx.dialogueOuvert || (ctx.depuisFenetreExterne !== null && ctx.depuisFenetreExterne < FENETRE_EXTERNE_MS);
}

/** Faut-il prendre l'écran au prochain geste ? */
export function doitReprendre(ctx: { possible: boolean; actif: boolean; auto: boolean; quitte: boolean; largeur: number }): boolean {
  return ctx.possible && !ctx.actif && ctx.auto && !ctx.quitte && ctx.largeur >= LARGEUR_MIN;
}

/** Une touche qui vaut geste : ni Échap, ni un modificateur seul, ni une touche de fonction. */
export function toucheVautGeste(key: string): boolean {
  return key !== "Escape" && !["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Tab"].includes(key) && !/^F\d{1,2}$/.test(key);
}

// --- navigateur -------------------------------------------------------------

const REPOS: KioskState = { possible: false, actif: false, auto: true };
let etat: KioskState = REPOS;
const abonnes = new Set<() => void>();
let installe = false;
let fenetreExterne: number | null = null;
/** La sortie en cours vient du bouton d'IRIS : elle est volontaire. */
let sortieVoulue = false;
let refus = 0;
/** Instant de la dernière sortie : une page qui se recharge sort du plein écran juste avant de disparaître. */
let sortieA = 0;

const lire = (store: "local" | "session", key: string): string | null => {
  try {
    return (store === "local" ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
};
const ecrire = (store: "local" | "session", key: string, value: string | null): void => {
  try {
    const s = store === "local" ? localStorage : sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* stockage refusé : le réglage ne vaut que pour cette page */
  }
};

/** Plein écran par l'API, ou poste lancé en kiosque / application installée / F11. */
function pleinEcran(): boolean {
  return !!document.fullscreenElement || window.matchMedia("(display-mode: fullscreen)").matches;
}

function relire(): void {
  const next: KioskState = {
    possible: document.fullscreenEnabled === true,
    actif: pleinEcran(),
    auto: lire("local", KIOSK_KEY) !== "off",
  };
  if (next.possible === etat.possible && next.actif === etat.actif && next.auto === etat.auto) return;
  etat = next;
  abonnes.forEach((f) => f());
}

/** Prend l'écran. À appeler depuis un geste ; un refus du navigateur est sans suite. */
export async function entrerPleinEcran(): Promise<void> {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  ecrire("session", LEFT_KEY, null);
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    refus = 0;
  } catch {
    refus += 1;
  }
  relire();
}

export async function quitterPleinEcran(): Promise<void> {
  if (!document.fullscreenElement) return;
  sortieVoulue = true;
  try {
    await document.exitFullscreen();
  } catch {
    sortieVoulue = false;
  }
}

/** Le bouton de la barre du haut. */
export function basculerPleinEcran(): void {
  void (document.fullscreenElement ? quitterPleinEcran() : entrerPleinEcran());
}

/** Réglage du poste : ouvrir IRIS en plein écran, ou non. */
export function reglerPleinEcranAuto(auto: boolean): void {
  ecrire("local", KIOSK_KEY, auto ? null : "off");
  if (auto) void entrerPleinEcran();
  relire();
}

/** Branche l'ouverture en plein écran, une fois pour l'onglet. */
export function installerKiosque(): void {
  if (installe || typeof document === "undefined") return;
  installe = true;
  relire();

  const reprendre = () => {
    // Trois refus de suite : le navigateur ne le permet pas ici, on n'insiste pas.
    if (refus >= 3) return;
    if (doitReprendre({ ...etat, quitte: lire("session", LEFT_KEY) === "1", largeur: window.innerWidth })) void entrerPleinEcran();
  };

  document.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted) return;
      const cible = e.target instanceof Element ? e.target.closest('input[type="file"], a[target="_blank"]') : null;
      if (cible) {
        // Le navigateur quitte le plein écran pour montrer sa propre fenêtre.
        fenetreExterne = Date.now();
        return;
      }
      reprendre();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.isTrusted && !e.metaKey && !e.ctrlKey && !e.altKey && toucheVautGeste(e.key)) reprendre();
  }, true);

  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) {
      const subie =
        !sortieVoulue &&
        sortieInvolontaire({
          dialogueOuvert: document.querySelector('[role="dialog"][aria-modal="true"]') !== null,
          depuisFenetreExterne: fenetreExterne === null ? null : Date.now() - fenetreExterne,
        });
      ecrire("session", LEFT_KEY, subie ? null : "1");
      sortieA = sortieVoulue ? 0 : Date.now();
      sortieVoulue = false;
      fenetreExterne = null;
    }
    relire();
  });
  // Recharger ou changer de page fait sortir du plein écran sans que personne
  // l'ait demandé, juste avant ou juste après le départ : on efface la trace.
  window.addEventListener("pagehide", () => {
    if (document.fullscreenElement || Date.now() - sortieA < 1_000) {
      ecrire("session", LEFT_KEY, null);
      sortieVoulue = false;
      fenetreExterne = Date.now();
    }
  });
  window.matchMedia("(display-mode: fullscreen)").addEventListener("change", relire);
}

export const kiosque = {
  subscribe(f: () => void): () => void {
    abonnes.add(f);
    return () => abonnes.delete(f);
  },
  get: (): KioskState => etat,
  getServer: (): KioskState => REPOS,
};
