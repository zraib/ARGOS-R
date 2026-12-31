// ============================================================================
// IRIS — ce qui ne se fait pas depuis un exercice
//
// Les comptes, les mots de passe, les profils et la matrice des modules sont
// ceux de la station : on y entre avec les siens, on ne les change pas de là.
// Ouvrir ou fermer un exercice se fait aussi depuis le réel.
// ============================================================================

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Le chemin est celui de l'API (`/api/…`), sans la recherche. */
export function refusedInExercise(method: string, path: string): boolean {
  const p = path.replace(/\/+$/, "").toLowerCase();
  const read = READS.has(method.toUpperCase());
  if (/^\/api\/exercises(\/|$)/.test(p)) return true;
  if (/^\/api\/auth\/(login|dev-token|password-reset-request|change-password)$/.test(p)) return true;
  if (/^\/api\/auth\/profile$/.test(p)) return !read;
  if (/^\/api\/iam\/users\/[^/]+\/temp-code$/.test(p)) return true;
  if (/^\/api\/iam\/(users|role-features)(\/|$)/.test(p)) return !read;
  if (/^\/api\/flags(\/|$)/.test(p)) return !read;
  return false;
}
