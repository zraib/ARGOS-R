// Journal d'audit : tri de ses entrées pour la lecture. Le serveur y inscrit
// chaque écriture réussie, ouvertures et fermetures de session comprises ;
// celles-ci sont de loin les plus nombreuses et noient les gestes
// d'administration.

/** Ce que l'écran montre : les gestes, les mouvements de session, ou tout. */
export type FiltreJournal = "actions" | "connexions" | "tout";

/** Routes de session : connexion, jeton de développement, choix du rôle, déconnexion. */
const SESSIONS = ["/auth/login", "/auth/dev-token", "/auth/select-role", "/auth/logout"];

/** Vrai pour une entrée de session, ouverture ou fermeture (la route est lue sans ses paramètres). */
export function estConnexion(entree: { path: string }): boolean {
  const route = entree.path.split("?")[0].replace(/\/+$/, "");
  return SESSIONS.some((o) => route.endsWith(o));
}

/** Les entrées retenues par un filtre, dans l'ordre reçu. */
export function filtrerJournal<E extends { path: string }>(entrees: readonly E[], filtre: FiltreJournal): E[] {
  if (filtre === "tout") return [...entrees];
  return entrees.filter((e) => estConnexion(e) === (filtre === "connexions"));
}
