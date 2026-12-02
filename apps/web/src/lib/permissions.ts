// ============================================================================
// ARGOS — permissions effectives du compte connecté, pour masquer un geste
//
// L'API reste l'autorité (RBAC default-deny) : l'écran ne fait que cacher un
// bouton qu'elle refuserait. Les permissions viennent de `/iam/me`, résolues
// côté serveur depuis le rôle actif ; `"*"` est le joker du Super Administrateur.
// Le crochet React qui les lit est dans `lib/usePermissions.ts`.
// ============================================================================

/** Permissions telles que `/iam/me` les renvoie : liste, joker, ou inconnues (`null`). */
export type Permissions = readonly string[] | "*" | null;

/** Le compte détient-il `name` ? Inconnues → non : on ne montre pas un geste au hasard. */
export function hasPermission(perms: Permissions, name: string): boolean {
  if (perms === "*") return true;
  return !!perms && perms.includes(name);
}

/**
 * Faut-il envoyer une lecture gardée par `name` ? Oui si le compte la détient,
 * et oui tant que ses permissions sont inconnues (`/iam/me` n'a pas répondu) :
 * le serveur tranchera. Non quand on sait qu'il la refuserait.
 */
export function mayRead(perms: Permissions, name: string): boolean {
  return perms === null || hasPermission(perms, name);
}
