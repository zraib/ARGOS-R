// Journal d'audit : tri de ses entrées pour la lecture. Le serveur y inscrit
// chaque écriture réussie, ouvertures de session comprises ; celles-ci sont de
// loin les plus nombreuses et noient les gestes d'administration.

/** Ce que l'écran montre : les gestes, les ouvertures de session, ou tout. */
export type FiltreJournal = "actions" | "connexions" | "tout";

/** Routes d'ouverture de session : connexion, jeton de développement, choix du rôle. */
const OUVERTURES = ["/auth/login", "/auth/dev-token", "/auth/select-role"];

/** Vrai pour une entrée d'ouverture de session (la route est lue sans ses paramètres). */
export function estConnexion(entree: { path: string }): boolean {
  const route = entree.path.split("?")[0].replace(/\/+$/, "");
  return OUVERTURES.some((o) => route.endsWith(o));
}

/** Les entrées retenues par un filtre, dans l'ordre reçu. */
export function filtrerJournal<E extends { path: string }>(entrees: readonly E[], filtre: FiltreJournal): E[] {
  if (filtre === "tout") return [...entrees];
  return entrees.filter((e) => estConnexion(e) === (filtre === "connexions"));
}
